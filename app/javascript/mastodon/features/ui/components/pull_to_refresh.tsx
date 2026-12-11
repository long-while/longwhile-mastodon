import { useEffect, useRef } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import { useLocation } from 'react-router-dom';

import ArrowDownIcon from '@/material-icons/400-24px/arrow_downward.svg?react';
import RefreshIcon from '@/material-icons/400-24px/refresh.svg?react';
import { Icon } from 'mastodon/components/icon';
import { prefersReducedMotion } from 'mastodon/features/ui/util/tab_slide';
import { isStandaloneDisplay } from 'mastodon/utils/display_mode';
import { installEdgeBounce } from 'mastodon/utils/edge_bounce';
import {
  INDICATOR_OFFSET,
  INLINE_HOLD_PX,
  PULL_THRESHOLD,
  canStartPull,
  currentPullRefresh,
  pullDistance,
  runRefresh,
} from 'mastodon/utils/pull_to_refresh';
import type { RefreshCommit } from 'mastodon/utils/pull_to_refresh';

const messages = defineMessages({
  reload: { id: 'navigation_panel.reload', defaultMessage: 'Reload' },
});

const SPINNER_SPOKES = [0, 1, 2, 3, 4, 5, 6, 7];

const DIRECTION_SLOP = 8;

interface Gesture {
  startX: number;
  startY: number;
  decided: boolean;
  distance: number;
}

const paint = (el: HTMLElement, distance: number) => {
  el.style.setProperty('--pull-distance', `${distance}px`);
  el.style.setProperty(
    '--pull-turn',
    `${(distance / PULL_THRESHOLD) * 270}deg`,
  );
  el.classList.toggle('pull-to-refresh--visible', distance > 0);
  el.classList.toggle('pull-to-refresh--armed', distance >= PULL_THRESHOLD);
};

const followGesture = (g: Gesture, touch: Touch): boolean => {
  const dx = touch.clientX - g.startX;

  if (!g.decided) {
    const slopDy = touch.clientY - g.startY;
    if (Math.abs(dx) < DIRECTION_SLOP && Math.abs(slopDy) < DIRECTION_SLOP)
      return true;
    if (slopDy <= 0 || Math.abs(dx) > slopDy) return false;
    g.decided = true;
    g.startY = touch.clientY;
  }

  if (window.scrollY > 0) return false;

  g.distance = pullDistance(touch.clientY - g.startY);

  return true;
};

const PULLING_CLASS = 'columns-area--pulling';

const HOLD_SETTLE = '560ms cubic-bezier(0.2, 0.7, 0.4, 1)';
const RETURN_MS = 200;
const RETURN_DELAY_MS = 30;
const RETURN = `${RETURN_MS}ms cubic-bezier(0.45, 0.05, 0.6, 1)`;
const CANCEL_MS = 360;
const CANCEL = `${CANCEL_MS}ms cubic-bezier(0.2, 0.7, 0.4, 1)`;

interface Inline {
  page: HTMLElement;
  clip: HTMLElement;
}

interface Motion {
  curve: string;
  ms: number;
  delay: number;
}

const mobilePage = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.columns-area--mobile');

const promoteLayer = (page: HTMLElement | null) => {
  if (page) page.style.willChange = 'transform';
};

const demoteLayer = (page: HTMLElement | null) => {
  if (page) page.style.willChange = '';
};

const headerBottom = (): number => {
  const header = document.querySelector<HTMLElement>('.tabs-bar__wrapper');
  return Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
};

const startInline = (clip: HTMLElement): Inline | null => {
  const page = mobilePage();
  if (!page) return null;

  page.style.transition = 'none';
  clip.style.setProperty('--lw-pull-transition', 'none');
  clip.style.top = `${headerBottom()}px`;
  page.classList.add(PULLING_CLASS);

  return { page, clip };
};

const paintInline = (inline: Inline, distance: number) => {
  const { page, clip } = inline;

  page.style.transform = distance > 0 ? `translate3d(0, ${distance}px, 0)` : '';
  clip.style.setProperty('--lw-pull-y', `${distance - INDICATOR_OFFSET}px`);
  clip.classList.toggle('pull-to-refresh-inline--visible', distance > 0);
};

const paintArmed = (inline: Inline, armed: boolean) => {
  inline.clip.classList.toggle('pull-to-refresh-inline--armed', armed);
};

const motionReduced = prefersReducedMotion;

const settleInline = (inline: Inline, distance: number, motion: Motion) => {
  const transition = motionReduced()
    ? 'none'
    : `transform ${motion.curve} ${motion.delay}ms`;
  inline.page.style.transition = transition;
  inline.clip.style.setProperty('--lw-pull-transition', transition);
  paintInline(inline, distance);
};

const clearInline = (inline: Inline) => {
  inline.clip.classList.remove(
    'pull-to-refresh-inline--visible',
    'pull-to-refresh-inline--armed',
    'pull-to-refresh-inline--refreshing',
  );
  inline.clip.style.removeProperty('--lw-pull-transition');
  inline.clip.style.removeProperty('--lw-pull-y');
  inline.page.style.transition = '';
  inline.page.style.transform = '';
  inline.page.classList.remove(PULLING_CLASS);
  demoteLayer(inline.page);
};

const CANCEL_MOTION: Motion = { curve: CANCEL, ms: CANCEL_MS, delay: 0 };
const RETURN_MOTION: Motion = {
  curve: RETURN,
  ms: RETURN_MS,
  delay: RETURN_DELAY_MS,
};

const createInlineReleaser = () => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: Inline | null = null;
  let pendingCommit: RefreshCommit | null = null;

  const runCommit = () => {
    const commit = pendingCommit;
    pendingCommit = null;
    commit?.();
  };

  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    pending = null;
    runCommit();
  };

  const release = (
    inline: Inline,
    motion: Motion = CANCEL_MOTION,
    commit: RefreshCommit | null = null,
  ) => {
    cancel();
    settleInline(inline, 0, motion);
    pending = inline;
    pendingCommit = commit;
    timer = setTimeout(
      () => {
        timer = null;
        pending = null;
        clearInline(inline);
        runCommit();
      },
      motion.delay + motion.ms + 20,
    );
  };

  const flush = () => {
    const leftover = pending;
    cancel();
    if (leftover) clearInline(leftover);
  };

  return { cancel, release, flush };
};

interface Hold {
  inline: Inline;
}

const usePullGesture = (
  indicatorRef: React.RefObject<HTMLDivElement>,
  clipRef: React.RefObject<HTMLDivElement>,
  releaseHoldRef: React.MutableRefObject<(() => void) | null>,
) => {
  useEffect(() => {
    let gesture: Gesture | null = null;
    let inline: Inline | null = null;
    let hold: Hold | null = null;
    const indicator = indicatorRef.current;
    const clip = clipRef.current;

    if (!indicator || !clip) return undefined;

    const releaser = createInlineReleaser();

    let primed: HTMLElement | null = null;

    const unprime = () => {
      if (primed && !inline && !hold) demoteLayer(primed);
      primed = null;
    };

    const reset = () => {
      gesture = null;
      paint(indicator, 0);
      if (!inline) {
        unprime();
        return;
      }
      const current = inline;
      inline = null;
      primed = null;
      releaser.release(current);
    };

    const endHold = (target: Hold | null, commit: RefreshCommit | null = null) => {
      if (!hold || hold !== target) {
        commit?.();
        return;
      }
      hold = null;
      target.inline.clip.classList.remove(
        'pull-to-refresh-inline--visible',
        'pull-to-refresh-inline--refreshing',
      );
      releaser.release(target.inline, RETURN_MOTION, commit);
    };

    releaseHoldRef.current = () => {
      reset();
      endHold(hold);
    };

    const startHold = (current: Inline, refresh: () => Promise<unknown>) => {
      const mine: Hold = { inline: current };
      hold = mine;
      current.clip.classList.add('pull-to-refresh-inline--refreshing');
      settleInline(current, INLINE_HOLD_PX, {
        curve: HOLD_SETTLE,
        ms: 0,
        delay: 0,
      });
      void runRefresh(refresh).then((commit) => {
        endHold(mine, commit);
      });
    };

    const handleStart = (e: TouchEvent) => {
      const touch = e.touches[0];

      if (e.touches.length !== 1) {
        if (gesture) reset();
        return;
      }

      if (hold || !touch || !canStartPull(e.target)) {
        gesture = null;
        return;
      }

      gesture = {
        startX: touch.clientX,
        startY: touch.clientY,
        decided: false,
        distance: 0,
      };

      if (window.scrollY <= 0 && currentPullRefresh() && !inline) {
        primed = mobilePage();
        promoteLayer(primed);
      }
    };

    const handleMove = (e: TouchEvent) => {
      const touch = e.touches[0];

      if (!gesture || !touch) return;
      if (!followGesture(gesture, touch)) {
        reset();
        return;
      }
      if (!gesture.decided) return;

      if (currentPullRefresh()) {
        if (!inline) {
          releaser.cancel();
          inline = startInline(clip);
          if (inline) promoteLayer(inline.page);
          primed = null;
        }
        if (inline) {
          paintInline(inline, gesture.distance);
          paintArmed(inline, gesture.distance >= PULL_THRESHOLD);
          return;
        }
      }
      paint(indicator, gesture.distance);
    };

    const handleEnd = () => {
      if (!gesture) return;

      const armed = gesture.distance >= PULL_THRESHOLD;
      const refresh = currentPullRefresh();

      if (armed && inline && refresh) {
        const current = inline;
        gesture = null;
        inline = null;
        startHold(current, refresh);
        return;
      }

      if (armed && !inline) {
        indicator.classList.add('pull-to-refresh--refreshing');
        window.location.reload();
        return;
      }

      reset();
    };

    window.addEventListener('touchstart', handleStart, { passive: true });
    window.addEventListener('touchmove', handleMove, { passive: true });
    window.addEventListener('touchend', handleEnd);
    window.addEventListener('touchcancel', reset);

    return () => {
      window.removeEventListener('touchstart', handleStart);
      window.removeEventListener('touchmove', handleMove);
      window.removeEventListener('touchend', handleEnd);
      window.removeEventListener('touchcancel', reset);
      releaseHoldRef.current = null;
      releaser.flush();
      [inline, hold?.inline].forEach((leftover) => {
        if (leftover) clearInline(leftover);
      });
      hold = null;
    };
  }, [indicatorRef, clipRef, releaseHoldRef]);
};

export const PullToRefresh: React.FC = () => {
  const intl = useIntl();
  const indicatorRef = useRef<HTMLDivElement>(null);
  const clipRef = useRef<HTMLDivElement>(null);
  const releaseHoldRef = useRef<(() => void) | null>(null);
  const { pathname } = useLocation();

  usePullGesture(indicatorRef, clipRef, releaseHoldRef);
  useEffect(installEdgeBounce, []);

  useEffect(() => {
    releaseHoldRef.current?.();
  }, [pathname]);

  return (
    <>
      <div
        ref={indicatorRef}
        className='pull-to-refresh'
        role='status'
        aria-label={intl.formatMessage(messages.reload)}
      >
        <Icon id='refresh' icon={RefreshIcon} className='pull-to-refresh__icon' />
      </div>
      <div
        ref={clipRef}
        className='pull-to-refresh-inline'
        role='status'
        aria-label={intl.formatMessage(messages.reload)}
      >
        <div className='pull-to-refresh-inline__indicator'>
          <Icon
            id='arrow_downward'
            icon={ArrowDownIcon}
            className='pull-to-refresh-inline__arrow'
          />
          <span className='pull-to-refresh-inline__spinner' aria-hidden>
            {SPINNER_SPOKES.map((spoke) => (
              <span key={spoke} className='pull-to-refresh-inline__spoke' />
            ))}
          </span>
        </div>
      </div>
    </>
  );
};

export const StandalonePullToRefresh: React.FC = () =>
  isStandaloneDisplay() ? <PullToRefresh /> : null;
