import { useEffect, useRef } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import { useLocation } from 'react-router-dom';

import RefreshIcon from '@/material-icons/400-24px/refresh.svg?react';
import { Icon } from 'mastodon/components/icon';
import { prefersReducedMotion } from 'mastodon/features/ui/util/tab_slide';
import { isStandaloneDisplay } from 'mastodon/utils/display_mode';
import { installEdgeBounce } from 'mastodon/utils/edge_bounce';
import {
  INLINE_HOLD_PX,
  PULL_THRESHOLD,
  canStartPull,
  currentPullRefresh,
  pullDistance,
  runRefresh,
} from 'mastodon/utils/pull_to_refresh';

const messages = defineMessages({
  reload: { id: 'navigation_panel.reload', defaultMessage: 'Reload' },
});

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
  const dy = touch.clientY - g.startY;

  if (!g.decided) {
    if (Math.abs(dx) < DIRECTION_SLOP && Math.abs(dy) < DIRECTION_SLOP)
      return true;
    if (dy <= 0 || Math.abs(dx) > dy) return false;
    g.decided = true;
    g.startY = touch.clientY;
  }

  if (window.scrollY > 0) return false;

  g.distance = pullDistance(dy);

  return true;
};

const STRETCH_CLASS = 'tabs-bar__wrapper--stretching';
const SPINNER_HALF = 14;
const FALLBACK_ROW_CENTER = 26;

interface Inline {
  page: HTMLElement;
  header: HTMLElement | null;
  spinner: HTMLElement;
  top: number;
}

const spinnerTop = (header: HTMLElement | null): number => {
  const anchor = header?.querySelector('.column-header__logo, .column-header__title');
  if (anchor) {
    const rect = anchor.getBoundingClientRect();
    return rect.top + rect.height / 2 - SPINNER_HALF;
  }
  const top = Math.max(0, header?.getBoundingClientRect().top ?? 0);
  return top + FALLBACK_ROW_CENTER - SPINNER_HALF;
};

const startInline = (spinner: HTMLElement): Inline | null => {
  const page = document.querySelector<HTMLElement>('.columns-area--mobile');
  if (!page) return null;

  const header = document.querySelector<HTMLElement>('.tabs-bar__wrapper');
  const top = spinnerTop(header);

  [page, header, spinner].forEach((el) => {
    if (el) el.style.transition = 'none';
  });
  header?.classList.add(STRETCH_CLASS);
  spinner.style.top = `${top}px`;

  return { page, header, spinner, top };
};

const paintInline = (inline: Inline, distance: number) => {
  const { page, header, spinner, top } = inline;
  const progress = Math.min(1, distance / PULL_THRESHOLD);

  page.style.transform = distance > 0 ? `translate3d(0, ${distance}px, 0)` : '';
  if (header) {
    header.style.setProperty('--lw-pull-d', `${distance}px`);
    header.style.setProperty('--lw-pull-progress', String(progress));
  }
  spinner.style.transform = `translate3d(0, ${distance / 2}px, 0) rotate(${(distance / PULL_THRESHOLD) * 270}deg)`;
  spinner.style.opacity = String(progress);
  spinner.style.top = `${top}px`;
  spinner.classList.toggle('pull-to-refresh-inline--visible', distance > 0);
};

const SETTLE_MS = 200;
const SETTLE = `${SETTLE_MS}ms cubic-bezier(0.2, 0, 0, 1)`;

const motionReduced = prefersReducedMotion;

const settleInline = (inline: Inline, distance: number) => {
  const reduced = motionReduced();
  inline.page.style.transition = reduced ? 'none' : `transform ${SETTLE}`;
  if (inline.header) {
    inline.header.style.transition = reduced
      ? 'none'
      : `--lw-pull-d ${SETTLE}, --lw-pull-progress ${SETTLE}`;
  }
  inline.spinner.style.transition = reduced
    ? 'none'
    : `transform ${SETTLE}, opacity ${SETTLE}`;
  paintInline(inline, distance);
};

const clearInline = (inline: Inline) => {
  inline.spinner.classList.remove(
    'pull-to-refresh-inline--visible',
    'pull-to-refresh-inline--refreshing',
  );
  [inline.page, inline.header, inline.spinner].forEach((el) => {
    if (!el) return;
    el.style.transition = '';
    el.style.transform = '';
    el.style.opacity = '';
  });
  inline.header?.classList.remove(STRETCH_CLASS);
  inline.header?.style.removeProperty('--lw-pull-progress');
  inline.header?.style.removeProperty('--lw-pull-d');
};

const createInlineReleaser = () => {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: Inline | null = null;

  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    pending = null;
  };

  const release = (inline: Inline) => {
    cancel();
    settleInline(inline, 0);
    pending = inline;
    timer = setTimeout(() => {
      timer = null;
      pending = null;
      clearInline(inline);
    }, SETTLE_MS + 20);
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
  spinnerRef: React.RefObject<HTMLDivElement>,
  releaseHoldRef: React.MutableRefObject<(() => void) | null>,
) => {
  useEffect(() => {
    let gesture: Gesture | null = null;
    let inline: Inline | null = null;
    let hold: Hold | null = null;
    const indicator = indicatorRef.current;
    const spinner = spinnerRef.current;

    if (!indicator || !spinner) return undefined;

    const releaser = createInlineReleaser();

    const reset = () => {
      gesture = null;
      paint(indicator, 0);
      if (!inline) return;
      const current = inline;
      inline = null;
      releaser.release(current);
    };

    const endHold = (target: Hold | null) => {
      if (!hold || hold !== target) return;
      hold = null;
      target.inline.spinner.classList.remove(
        'pull-to-refresh-inline--refreshing',
      );
      releaser.release(target.inline);
    };

    releaseHoldRef.current = () => {
      reset();
      endHold(hold);
    };

    const startHold = (current: Inline, refresh: () => Promise<unknown>) => {
      const mine: Hold = { inline: current };
      hold = mine;
      settleInline(current, INLINE_HOLD_PX);
      current.spinner.classList.add('pull-to-refresh-inline--refreshing');
      void runRefresh(refresh).finally(() => {
        endHold(mine);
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
          inline = startInline(spinner);
        }
        if (inline) {
          paintInline(inline, gesture.distance);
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
  }, [indicatorRef, spinnerRef, releaseHoldRef]);
};

export const PullToRefresh: React.FC = () => {
  const intl = useIntl();
  const indicatorRef = useRef<HTMLDivElement>(null);
  const spinnerRef = useRef<HTMLDivElement>(null);
  const releaseHoldRef = useRef<(() => void) | null>(null);
  const { pathname } = useLocation();

  usePullGesture(indicatorRef, spinnerRef, releaseHoldRef);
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
        ref={spinnerRef}
        className='pull-to-refresh-inline'
        role='status'
        aria-label={intl.formatMessage(messages.reload)}
      >
        <span className='pull-to-refresh-inline__ring' />
      </div>
    </>
  );
};

export const StandalonePullToRefresh: React.FC = () =>
  isStandaloneDisplay() ? <PullToRefresh /> : null;
