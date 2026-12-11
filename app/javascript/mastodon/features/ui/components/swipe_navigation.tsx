import { useCallback, useEffect, useRef, useState } from 'react';

import { closeNavigation, openNavigation } from 'mastodon/actions/navigation';
import { classifyGesture } from 'mastodon/features/pending-mentions/swipe_gesture';
import type { GestureAxis } from 'mastodon/features/pending-mentions/swipe_gesture';
import { useAppDispatch, useAppSelector } from 'mastodon/store';
import { markAppBack } from 'mastodon/utils/app_back';
import { isStandaloneDisplay } from 'mastodon/utils/display_mode';
import { installEdgeBackGuard } from 'mastodon/utils/edge_back_guard';
import {
  actionFor,
  backCommitsOnRelease,
  currentSwipeScreen,
  dragProgress,
  drawerHeldOpensOnRelease,
  drawerOpensOnRelease,
  releaseVelocity,
  tabCommitsOnRelease,
} from 'mastodon/utils/swipe_navigation';
import type {
  SwipeAction,
  VelocitySample,
} from 'mastodon/utils/swipe_navigation';

import {
  dragDrawer,
  holdDrawer,
  isDrawerAnimating,
  isDrawerPushEnabled,
  settleDrawer,
} from '../util/drawer_motion';
import { beginBackDrag, findBackButton } from '../util/page_transition';
import type { BackDrag } from '../util/page_transition';
import {
  TAB_SETTLE_MS,
  TAB_SWIPING_CLASS,
  finishTab,
  isTabSettling,
  moveTab,
  setSwipeGhost,
  startTabDrag,
} from '../util/tab_slide';
import type { TabDrag } from '../util/tab_slide';

export { TAB_SETTLE_MS, TAB_SWIPING_CLASS };

const IGNORED_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '.lw-modal',
  '.modal-root',
  '.dropdown-menu',
  '.video-player',
  '.audio-player',
  '.search__popout',
  '[data-swipe-ignore]',
].join(', ');

const scrollsSideways = (el: Element) => {
  if (el.scrollWidth <= el.clientWidth + 1) return false;

  const { overflowX } = window.getComputedStyle(el);

  return overflowX === 'auto' || overflowX === 'scroll';
};

export const canStartSwipe = (target: EventTarget | null): boolean => {
  if (document.body.classList.contains('with-modals--active')) return false;
  if (!(target instanceof Element)) return false;
  if (target.closest(IGNORED_SELECTOR)) return false;

  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    if (scrollsSideways(el)) return false;
  }

  return true;
};

interface Gesture {
  startX: number;
  startY: number;
  axis: GestureAxis;
  drawerOpen: boolean;
  action: SwipeAction;
  samples: VelocitySample[];
  progress: number;
  tab: TabDrag | null;
  back: BackDrag | null;
  held: boolean;
  base: number;
  dx0: number;
  resumeOpen: boolean;
}

const noop = () => undefined;

const startBack = (g: Gesture, button: HTMLElement): SwipeAction => {
  g.back = beginBackDrag(button, () => {
    markAppBack('swipe');
    button.click();
  });
  return g.back ? { kind: 'back' } : null;
};

const decide = (g: Gesture, dx: number, dy: number, ghost: HTMLElement) => {
  g.axis = classifyGesture(dx, dy);
  if (g.axis !== 'horizontal') return;

  const screen = currentSwipeScreen();
  g.action = actionFor(screen, g.drawerOpen, dx);

  if (g.action?.kind === 'drawer' && !isDrawerPushEnabled()) g.action = null;

  if (g.held && isDrawerPushEnabled()) {
    g.action = { kind: 'drawer' };
    g.dx0 = dx;
  }

  if (dx > 0 && !g.drawerOpen && !g.held && g.action?.kind !== 'tab') {
    const button = findBackButton();
    if (button) g.action = startBack(g, button);
  }

  if (g.action?.kind === 'tab' && screen) {
    g.tab = startTabDrag(screen, g.action.to, ghost);
    if (!g.tab) g.action = null;
  }
};

const release = (
  gesture: Gesture,
  cancelled: boolean,
  setDrawer: (open: boolean) => void,
) => {
  const velocity = cancelled ? 0 : releaseVelocity(gesture.samples);

  if (gesture.back) {
    gesture.back.release(
      !cancelled && backCommitsOnRelease(gesture.progress, velocity),
    );
    return;
  }

  if (gesture.tab) {
    const { tab } = gesture;
    const commit =
      !cancelled && tabCommitsOnRelease(tab.offset, tab.width, velocity);
    finishTab(tab, commit, noop);
    return;
  }

  const open = drawerOpenAfter(gesture, cancelled, velocity);
  settleDrawer(open, cancelled ? 0 : velocity * 1000);
  if (open !== gesture.drawerOpen) setDrawer(open);
};

const drawerOpenAfter = (
  gesture: Gesture,
  cancelled: boolean,
  velocity: number,
): boolean => {
  if (cancelled) return gesture.held ? gesture.resumeOpen : gesture.drawerOpen;
  if (gesture.held) return drawerHeldOpensOnRelease(gesture.progress, velocity);

  return drawerOpensOnRelease(gesture.drawerOpen, velocity, gesture.progress);
};

const resumeHeld = (gesture: Gesture) => {
  if (gesture.held) settleDrawer(gesture.resumeOpen);
};

const newGesture = (touch: Touch, timeStamp: number, open: boolean): Gesture => ({
  startX: touch.clientX,
  startY: touch.clientY,
  axis: 'pending',
  drawerOpen: open,
  action: null,
  samples: [{ x: touch.clientX, t: timeStamp }],
  progress: open ? 1 : 0,
  tab: null,
  back: null,
  held: false,
  base: open ? 1 : 0,
  dx0: 0,
  resumeOpen: open,
});

const holdIfAnimating = (gesture: Gesture) => {
  if (!isDrawerAnimating()) return;

  const held = holdDrawer();
  gesture.held = true;
  gesture.base = held.progress;
  gesture.progress = held.progress;
  gesture.resumeOpen = held.open;
};

const useGestureHandlers = (
  ghostRef: React.RefObject<HTMLDivElement>,
  drawerOpenRef: React.MutableRefObject<boolean>,
  setDrawer: (open: boolean) => void,
) => {
  useEffect(() => {
    let g: Gesture | null = null;

    const end = (cancelled: boolean) => {
      const gesture = g;
      g = null;
      if (!gesture) return;
      if (!gesture.action) {
        resumeHeld(gesture);
        return;
      }

      release(gesture, cancelled, setDrawer);
    };

    const onStart = (e: TouchEvent) => {
      end(true);
      const touch = e.touches[0];
      if (isTabSettling() || e.touches.length !== 1 || !touch) return;
      if (!canStartSwipe(e.target)) return;
      if (!drawerOpenRef.current && !currentSwipeScreen() && !findBackButton()) {
        return;
      }

      g = newGesture(touch, e.timeStamp, drawerOpenRef.current);
      holdIfAnimating(g);
    };

    const onMove = (e: TouchEvent) => {
      const touch = e.touches[0];
      const ghost = ghostRef.current;
      if (!g || !touch || !ghost) return;
      if (e.touches.length !== 1) {
        end(true);
        return;
      }

      const dx = touch.clientX - g.startX;
      if (g.axis === 'pending') decide(g, dx, touch.clientY - g.startY, ghost);
      if (g.axis === 'vertical' || (g.axis === 'horizontal' && !g.action)) {
        resumeHeld(g);
        g = null;
        return;
      }
      if (g.axis !== 'horizontal') return;

      if (e.cancelable) e.preventDefault();
      g.samples.push({ x: touch.clientX, t: e.timeStamp });
      if (g.samples.length > 12) g.samples.shift();

      if (g.back) {
        g.progress = dx / window.innerWidth;
        g.back.move(g.progress);
      } else if (g.tab) moveTab(g.tab, dx);
      else {
        g.progress = dragProgress(g.base, dx - g.dx0);
        dragDrawer(g.progress);
      }
    };

    const onEnd = (e: TouchEvent) => {
      end(e.type === 'touchcancel');
    };

    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: false });
    document.addEventListener('touchend', onEnd);
    document.addEventListener('touchcancel', onEnd);

    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onEnd);
      end(true);
    };
  }, [ghostRef, drawerOpenRef, setDrawer]);
};

const GhostRows: React.FC = () => (
  <>
    {[0, 1, 2, 3, 4, 5].map((row) => (
      <div className='lw-swipe-ghost__row' key={row}>
        <span className='lw-swipe-ghost__avatar' />
        <span className='lw-swipe-ghost__lines'>
          <span className='lw-swipe-ghost__line lw-swipe-ghost__line--short' />
          <span className='lw-swipe-ghost__line' />
          <span className='lw-swipe-ghost__line lw-swipe-ghost__line--mid' />
        </span>
      </div>
    ))}
  </>
);

const SwipeNavigationController: React.FC = () => {
  const dispatch = useAppDispatch();
  const drawerOpen = useAppSelector(
    (state) => state.navigation.open,
  );
  const drawerOpenRef = useRef(drawerOpen);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const setGhostRef = useCallback((element: HTMLDivElement | null) => {
    ghostRef.current = element;
    setSwipeGhost(element);
  }, []);
  const setDrawerRef = useRef((open: boolean) => {
    dispatch(open ? openNavigation() : closeNavigation());
  });

  drawerOpenRef.current = drawerOpen;
  useGestureHandlers(ghostRef, drawerOpenRef, setDrawerRef.current);
  useEffect(installEdgeBackGuard, []);

  return (
    <div className='lw-swipe-ghost' ref={setGhostRef} aria-hidden>
      <GhostRows />
    </div>
  );
};

export const SwipeNavigation: React.FC = () => {
  const [standalone] = useState(isStandaloneDisplay);

  return standalone ? <SwipeNavigationController /> : null;
};
