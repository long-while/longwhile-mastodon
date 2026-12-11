import {
  TAB_SWIPING_CLASS,
  isTabSettling,
} from 'mastodon/features/ui/util/tab_slide';

export const PULL_THRESHOLD = 52;
export const INDICATOR_OFFSET = 24;

export const RUBBER_BAND_COEFFICIENT = 0.55;

export const pullDistance = (
  dy: number,
  height: number = window.innerHeight,
): number => {
  if (dy <= 0 || height <= 0) return 0;

  return (1 - 1 / ((dy * RUBBER_BAND_COEFFICIENT) / height + 1)) * height;
};

const IGNORED_SELECTOR = [
  '.navigation-panel__container',
  '.modal-root__container',
  '.lw-modal',
  '.account-switcher__manage-overlay',
  '.dropdown-menu',
  '.dm-room',
  '.lw-compose-page',
  '.dm-room-list--selecting',
  '.media-gallery',
  '.video-player',
  '.audio-player',
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
].join(', ');

const DRAWER_ACTIVE_CLASS = 'lw-drawer-active';

const isScrolledContainer = (el: Element): boolean => {
  if (el.scrollTop <= 0) return false;

  const { overflowY } = window.getComputedStyle(el);

  return overflowY === 'auto' || overflowY === 'scroll';
};

export const canStartPull = (target: EventTarget | null): boolean => {
  if (window.scrollY > 0) return false;
  if (document.body.classList.contains('with-modals--active')) return false;
  if (!(target instanceof Element)) return false;
  const root = document.documentElement.classList;
  if (root.contains(DRAWER_ACTIVE_CLASS) || root.contains(TAB_SWIPING_CLASS))
    return false;
  if (isTabSettling()) return false;
  if (target.closest(IGNORED_SELECTOR)) return false;

  for (
    let el: Element | null = target;
    el && el !== document.body;
    el = el.parentElement
  ) {
    if (isScrolledContainer(el)) return false;
  }

  return true;
};

export const INLINE_HOLD_PX = 50;
export const MIN_SPIN_MS = 500;

export type RefreshCommit = () => void;

type Refresher = () => Promise<unknown>;

const refreshers: Refresher[] = [];

export const registerPullRefresh = (refresh: Refresher): (() => void) => {
  refreshers.push(refresh);

  return () => {
    const index = refreshers.lastIndexOf(refresh);
    if (index !== -1) refreshers.splice(index, 1);
  };
};

export const currentPullRefresh = (): Refresher | null =>
  refreshers[refreshers.length - 1] ?? null;

export const runRefresh = async (
  refresh: Refresher,
  minimum: number = MIN_SPIN_MS,
): Promise<RefreshCommit | null> => {
  const [result] = await Promise.allSettled([
    refresh(),
    new Promise((resolve) => setTimeout(resolve, minimum)),
  ]);

  return result.status === 'fulfilled' && typeof result.value === 'function'
    ? (result.value as RefreshCommit)
    : null;
};
