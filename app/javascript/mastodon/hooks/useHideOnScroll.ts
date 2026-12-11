import { useCallback, useEffect, useState } from 'react';

import { isStandaloneDisplay } from 'mastodon/utils/display_mode';

export const SHOW_AFTER_SCROLL_UP = 150;
export const HIDE_AFTER_SCROLL_DOWN = 8;

export const HIDDEN_CLASS = 'tabs-bar__wrapper--hidden';

export const CHROME_RESET_EVENT = 'lw:scroll-chrome-reset';

export const resetScrollChrome = () => {
  window.dispatchEvent(new Event(CHROME_RESET_EVENT));
};

interface State {
  lastY: number;
  down: number;
  up: number;
  hidden: boolean;
}

export const nextHeaderState = (
  state: State,
  y: number,
  headerHeight: number,
): State => {
  const delta = y - state.lastY;

  if (y <= headerHeight) {
    return { lastY: y, down: 0, up: 0, hidden: false };
  }

  if (delta > 0) {
    const down = state.down + delta;
    return {
      lastY: y,
      down,
      up: 0,
      hidden: state.hidden || down >= HIDE_AFTER_SCROLL_DOWN,
    };
  }

  if (delta < 0) {
    const up = state.up - delta;
    return {
      lastY: y,
      down: 0,
      up,
      hidden: state.hidden && up < SHOW_AFTER_SCROLL_UP,
    };
  }

  return state;
};

interface Options {
  className: string;
  topZone: (target: HTMLElement) => number;
}

const NON_TEXT_INPUTS = new Set(['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'file', 'color', 'image']);

export const isTextEntryFocused = (el: Element | null = document.activeElement): boolean => {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(el.type);
  return el instanceof HTMLElement && el.isContentEditable;
};

const useScrollDirectionClass = (
  resolveTarget: () => HTMLElement | null | undefined,
  enabled: boolean,
  { className, topZone }: Options,
) => {
  useEffect(() => {
    const target = resolveTarget();
    if (!enabled || !target) return undefined;

    let state: State = { lastY: window.scrollY, down: 0, up: 0, hidden: false };
    let frame: number | null = null;

    const apply = () => {
      frame = null;
      if (isTextEntryFocused()) {
        state = { lastY: window.scrollY, up: 0, down: 0, hidden: false };
        target.classList.remove(className);
        return;
      }
      state = nextHeaderState(state, window.scrollY, topZone(target));
      target.classList.toggle(className, state.hidden);
    };

    const handleScroll = () => {
      frame ??= window.requestAnimationFrame(apply);
    };

    const handleFocusIn = () => {
      state = { ...state, up: 0, down: 0, hidden: false };
      target.classList.remove(className);
    };

    const handleReset = () => {
      state = { lastY: window.scrollY, up: 0, down: 0, hidden: false };
      target.classList.remove(className);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener(CHROME_RESET_EVENT, handleReset);
    target.addEventListener('focusin', handleFocusIn);

    return () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener(CHROME_RESET_EVENT, handleReset);
      target.removeEventListener('focusin', handleFocusIn);
      target.classList.remove(className);
    };
  }, [resolveTarget, enabled, className, topZone]);
};

export const SETTLE_AFTER_IDLE_MS = 150;
export const SETTLE_DURATION_MS = 200;

export interface FollowState {
  lastY: number;
  offset: number;
}

export const nextFollowState = (
  state: FollowState,
  y: number,
  distance: number,
): FollowState => {
  const offset = state.offset + (y - state.lastY);
  return {
    lastY: y,
    offset: Math.max(0, Math.min(offset, distance, y)),
  };
};

export const settledOffset = (
  offset: number,
  y: number,
  distance: number,
): number => (offset > 0 ? Math.max(0, Math.min(distance, y)) : 0);

const maxScrollY = () =>
  Math.max(document.documentElement.scrollHeight - window.innerHeight, 0);

const clampedScrollY = () => Math.max(0, Math.min(window.scrollY, maxScrollY()));

export const usableDistance = (distance: number, maxScroll: number) =>
  maxScroll >= distance ? distance : 0;

interface FollowTarget {
  element: HTMLElement;
  distance: () => number;
  apply: (offset: number, distance: number, settling: boolean) => void;
}

interface FollowLoop {
  onScroll: () => void;
  settle: () => void;
  reset: () => void;
}

const createFollowLoop = (
  target: FollowTarget,
  isTouching: () => boolean,
): FollowLoop => {
  let state: FollowState = { lastY: clampedScrollY(), offset: 0 };
  let frame: number | null = null;

  const step = () => {
    frame = null;
    const distance = target.distance();
    const wasHidden = state.offset > 0;
    if (isTextEntryFocused()) {
      state = { lastY: clampedScrollY(), offset: 0 };
      target.apply(0, distance, wasHidden);
      return;
    }
    state = nextFollowState(
      state,
      clampedScrollY(),
      usableDistance(distance, maxScrollY()),
    );
    target.apply(state.offset, distance, wasHidden && state.offset === 0);
  };

  const settle = () => {
    if (isTouching()) return;
    const distance = target.distance();
    const offset = settledOffset(
      state.offset,
      state.lastY,
      usableDistance(distance, maxScrollY()),
    );
    if (offset === state.offset) return;
    state = { ...state, offset };
    target.apply(offset, distance, true);
  };

  const reset = () => {
    state = { lastY: clampedScrollY(), offset: 0 };
    target.apply(0, target.distance(), true);
  };

  const onScroll = () => {
    frame ??= window.requestAnimationFrame(step);
  };

  return { onScroll, settle, reset };
};

const useScrollFollow = (
  resolveTarget: () => FollowTarget | null,
  enabled: boolean,
) => {
  useEffect(() => {
    const target = resolveTarget();
    if (!enabled || !target) return undefined;

    let touching = false;
    let idle: ReturnType<typeof setTimeout> | null = null;
    const loop = createFollowLoop(target, () => touching);

    const scheduleSettle = () => {
      if (idle !== null) clearTimeout(idle);
      idle = setTimeout(loop.settle, SETTLE_AFTER_IDLE_MS);
    };
    const handleScroll = () => {
      loop.onScroll();
      scheduleSettle();
    };
    const handleTouchStart = () => {
      touching = true;
    };
    const handleTouchEnd = (event: TouchEvent) => {
      touching = event.touches.length > 0;
      scheduleSettle();
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    target.element.addEventListener('focusin', loop.reset);
    window.addEventListener(CHROME_RESET_EVENT, loop.reset);
    target.apply(0, target.distance(), false);

    return () => {
      if (idle !== null) clearTimeout(idle);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
      target.element.removeEventListener('focusin', loop.reset);
      window.removeEventListener(CHROME_RESET_EVENT, loop.reset);
      target.apply(0, 0, false);
    };
  }, [resolveTarget, enabled]);
};

const settlingTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>();

const markSettling = (el: Element, className: string, settling: boolean) => {
  const pending = settlingTimers.get(el);
  if (pending !== undefined) clearTimeout(pending);
  el.classList.toggle(className, settling);
  if (!settling) return;
  settlingTimers.set(
    el,
    setTimeout(() => {
      el.classList.remove(className);
    }, SETTLE_DURATION_MS),
  );
};

export const FOLLOW_CLASS = 'tabs-bar__wrapper--follow';
export const MOVED_CLASS = 'tabs-bar__wrapper--moved';
export const SETTLING_CLASS = 'tabs-bar__wrapper--settling';

const APPENDED_TABS_SELECTOR = '.lw-tabs--bar, .notification__filter-bar';

const headerDistance = (wrapper: HTMLElement) => {
  const last =
    wrapper.querySelector<HTMLElement>(APPENDED_TABS_SELECTOR) ??
    wrapper.querySelector<HTMLElement>('.column-header');
  const bottom = last
    ? last.getBoundingClientRect().bottom - wrapper.getBoundingClientRect().top
    : wrapper.offsetHeight;
  return Math.max(bottom - 1, 0);
};

const headerFollowTarget = (wrapper: HTMLElement): FollowTarget => ({
  element: wrapper,
  distance: () => headerDistance(wrapper),
  apply: (offset, distance, settling) => {
    wrapper.classList.toggle(FOLLOW_CLASS, distance > 0);
    wrapper.classList.toggle(MOVED_CLASS, offset > 0);
    markSettling(wrapper, SETTLING_CLASS, settling);
    wrapper.style.setProperty('--lw-follow-offset', `${offset}px`);
    wrapper.style.setProperty(
      '--lw-follow-progress',
      String(distance > 0 ? offset / distance : 0),
    );
  },
});

export const BAR_MOVED_CLASS = 'lw-bar-moved';
export const BAR_SETTLING_CLASS = 'lw-bar-settling';

const barFollowTarget = (bar: HTMLElement): FollowTarget => ({
  element: bar,
  distance: () => bar.offsetHeight,
  apply: (offset, _distance, settling) => {
    const { body } = document;
    body.classList.toggle(BAR_MOVED_CLASS, offset > 0);
    markSettling(body, BAR_SETTLING_CLASS, settling);
    body.style.setProperty('--lw-bar-offset', `${offset}px`);
  },
});

const useStandalone = () => useState(isStandaloneDisplay)[0];

const wrapperHeight = (target: HTMLElement) => target.offsetHeight;

export const useHideOnScroll = (
  anchor: React.RefObject<HTMLElement>,
  enabled: boolean,
) => {
  const standalone = useStandalone();

  const resolveTarget = useCallback(
    () => anchor.current?.closest<HTMLElement>('.tabs-bar__wrapper'),
    [anchor],
  );

  const resolveFollowTarget = useCallback(() => {
    const wrapper = resolveTarget();
    return wrapper ? headerFollowTarget(wrapper) : null;
  }, [resolveTarget]);

  useScrollDirectionClass(resolveTarget, enabled && !standalone, {
    className: HIDDEN_CLASS,
    topZone: wrapperHeight,
  });
  useScrollFollow(resolveFollowTarget, enabled && standalone);
};

export const DIMMED_CLASS = 'ui__navigation-bar--dimmed';

const barHeight = (target: HTMLElement) => target.offsetHeight;

export const useDimOnScroll = (bar: React.RefObject<HTMLElement>) => {
  const standalone = useStandalone();

  const resolveTarget = useCallback(() => bar.current, [bar]);
  const resolveFollowTarget = useCallback(
    () => (bar.current ? barFollowTarget(bar.current) : null),
    [bar],
  );

  useScrollDirectionClass(resolveTarget, !standalone, {
    className: DIMMED_CLASS,
    topZone: barHeight,
  });
  useScrollFollow(resolveFollowTarget, standalone);
};
