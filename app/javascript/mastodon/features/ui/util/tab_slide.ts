import { flushSync } from 'react-dom';

import { tickHaptic } from 'mastodon/utils/haptics';
import { scrollDeltaToAnchor } from 'mastodon/utils/scroll_anchor';
import { PAGE_GAP, tabOffset } from 'mastodon/utils/swipe_navigation';
import type { SwipeScreen } from 'mastodon/utils/swipe_navigation';
import type { TabPeekSource } from 'mastodon/utils/tab_panes';
import { peekBox, peekShift } from 'mastodon/utils/tab_peek';

export const TAB_SETTLE_MS = 220;
const SETTLE_EASE_CURVE = 'cubic-bezier(0.2, 0, 0, 1)';
const SETTLE_EASE = `${TAB_SETTLE_MS}ms ${SETTLE_EASE_CURVE}`;
const ENTER_SHIFT = 36;

export const TAB_SWIPING_CLASS = 'lw-tab-swiping';

const PEEK_VARS = ['x', 'top', 'height', 'shift'].map((name) => `--lw-peek-${name}`);

export const prefersReducedMotion = (): boolean =>
  document.body.classList.contains('reduce-motion') ||
  (typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches);

export interface TabDrag {
  screen: SwipeScreen;
  to: number;
  direction: number;
  width: number;
  page: HTMLElement;
  bar: HTMLElement | null;
  ghost: HTMLElement;
  peek: HTMLElement | null;
  offset: number;
}

let settling = false;
let swipeGhost: HTMLElement | null = null;

export const isTabSettling = (): boolean => settling;

export const setSwipeGhost = (element: HTMLElement | null): void => {
  swipeGhost = element;
};

const translate = (el: HTMLElement | null, x: number) => {
  if (el) el.style.transform = `translate3d(${x}px, 0, 0)`;
};

const ghostX = (tab: TabDrag, offset: number) =>
  offset - tab.direction * (tab.width + PAGE_GAP);

interface PeekPlacement {
  page: HTMLElement;
  direction: number;
  width: number;
  clipTop: number;
}

const beginPeek = (
  source: TabPeekSource | null,
  { page, direction, width, clipTop }: PeekPlacement,
): HTMLElement | null => {
  if (!source) return null;

  const { element, anchor } = source;
  const pageTop = page.getBoundingClientRect().top;
  const box = peekBox(pageTop, clipTop, window.innerHeight);

  element.style.setProperty('--lw-peek-x', `${-direction * (width + PAGE_GAP)}px`);
  element.style.setProperty('--lw-peek-top', `${box.top}px`);
  element.style.setProperty('--lw-peek-height', `${box.height}px`);
  element.style.setProperty('--lw-peek-shift', '0px');
  element.dataset.peek = 'true';

  const scrollDelta = anchor ? scrollDeltaToAnchor(element, 0, anchor) : null;
  const shift = peekShift({
    scrollDelta,
    contentTopAtScrollZero: pageTop + window.scrollY,
    clipTop,
  });
  element.style.setProperty('--lw-peek-shift', `${shift}px`);

  return element;
};

const endPeek = (element: HTMLElement) => {
  delete element.dataset.peek;
  PEEK_VARS.forEach((name) => {
    element.style.removeProperty(name);
  });
};

export const startTabDrag = (
  screen: SwipeScreen,
  to: number,
  ghost: HTMLElement,
): TabDrag | null => {
  const page = document.querySelector<HTMLElement>('.columns-area--mobile');
  if (!page || page.style.transform) return null;

  const bar = page.querySelector<HTMLElement>('.lw-tabs');
  const header = document.querySelector('.tabs-bar__wrapper');
  const top = Math.max(
    0,
    header?.getBoundingClientRect().bottom ?? 0,
    bar?.getBoundingClientRect().bottom ?? 0,
  );
  const direction = to > screen.active ? -1 : 1;
  const width = window.innerWidth;

  document.documentElement.classList.add(TAB_SWIPING_CLASS);
  page.style.transition = 'none';
  translate(page, 0);

  const peek = beginPeek(screen.peek?.(to) ?? null, {
    page,
    direction,
    width,
    clipTop: top,
  });
  const tab: TabDrag = { screen, to, direction, width, page, bar, ghost, peek, offset: 0 };

  ghost.style.transition = 'none';
  if (!peek) {
    ghost.style.top = `${top}px`;
    translate(ghost, ghostX(tab, 0));
    ghost.classList.add('lw-swipe-ghost--visible');
  }

  return tab;
};

export const moveTab = (tab: TabDrag, dx: number): void => {
  tab.offset = tabOffset(dx, tab.direction);
  translate(tab.page, tab.offset);
  translate(tab.bar, -tab.offset);
  if (!tab.peek) translate(tab.ghost, ghostX(tab, tab.offset));
  tab.screen.paint?.(
    {
      from: tab.screen.active,
      to: tab.to,
      progress: Math.min(1, Math.abs(tab.offset) / tab.width),
    },
    true,
  );
};

const resetTab = (tab: TabDrag) => {
  [tab.page, tab.bar, tab.ghost].forEach((el) => {
    if (!el) return;
    el.style.transition = '';
    el.style.transform = '';
  });
  tab.ghost.classList.remove('lw-swipe-ghost--visible');
  if (tab.peek) endPeek(tab.peek);
  document.documentElement.classList.remove(TAB_SWIPING_CLASS);
};

const commitWithPeek = (tab: TabDrag, done: () => void) => {
  flushSync(() => {
    tab.screen.select?.(tab.to);
  });
  resetTab(tab);
  done();
};

const commitWithGhost = (tab: TabDrag, commit: boolean, done: () => void) => {
  if (commit) tab.screen.select?.(tab.to);
  else tab.screen.paint?.(null, false);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      resetTab(tab);
      done();
    });
  });
};

export const finishTab = (
  tab: TabDrag,
  commit: boolean,
  onDone: () => void,
): void => {
  const target = commit ? tab.direction * (tab.width + PAGE_GAP) : 0;
  const settleMs = prefersReducedMotion() ? 0 : TAB_SETTLE_MS;
  const done = () => {
    settling = false;
    onDone();
  };

  settling = true;
  [tab.page, tab.bar, tab.ghost].forEach((el) => {
    if (el) el.style.transition = settleMs ? `transform ${SETTLE_EASE}` : 'none';
  });
  translate(tab.page, target);
  translate(tab.bar, -target);
  if (!tab.peek) translate(tab.ghost, ghostX(tab, target));
  tab.screen.paint?.(
    { from: tab.screen.active, to: tab.to, progress: commit ? 1 : 0 },
    false,
  );
  if (commit) tickHaptic();

  window.setTimeout(() => {
    try {
      if (tab.peek && commit) commitWithPeek(tab, done);
      else commitWithGhost(tab, commit, done);
    } catch (error) {
      resetTab(tab);
      done();
      throw error;
    }
  }, settleMs);
};

export const resetTabSlideState = (): void => {
  settling = false;
};

const playEnter = (direction: number) => {
  const page = document.querySelector<HTMLElement>('.columns-area--mobile');
  if (!page || typeof page.animate !== 'function') return;

  page.animate(
    [
      { transform: `translate3d(${-direction * ENTER_SHIFT}px, 0, 0)`, opacity: 0.35 },
      { transform: 'translate3d(0, 0, 0)', opacity: 1 },
    ],
    { duration: TAB_SETTLE_MS, easing: SETTLE_EASE_CURVE },
  );
};

export const animateTabChange = (
  screen: SwipeScreen,
  to: number,
  commit: () => void,
): boolean => {
  if (settling) return true;
  if (prefersReducedMotion() || Math.abs(to - screen.active) !== 1) return false;

  const direction = to > screen.active ? -1 : 1;

  if (!screen.peek) {
    commit();
    playEnter(direction);
    return true;
  }

  if (!swipeGhost) return false;

  const tab = startTabDrag(screen, to, swipeGhost);
  if (!tab) return false;

  void tab.page.offsetWidth;
  finishTab(tab, true, () => undefined);

  return true;
};
