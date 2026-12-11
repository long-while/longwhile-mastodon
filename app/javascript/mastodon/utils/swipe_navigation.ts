import type { TabPeekSource } from 'mastodon/utils/tab_panes';

export const DRAWER_WIDTH = 285;
export const PAGE_GAP = 12;
export const DRAWER_FLICK_VELOCITY = 0.3;
export const TAB_FLICK_VELOCITY = 0.35;
export const TAB_FLICK_MIN_PX = 30;
export const TAB_COMMIT_RATIO = 0.5;
const VELOCITY_WINDOW_MS = 100;

export interface SwipeTabPaint {
  from: number;
  to: number;
  progress: number;
}

export interface SwipeScreen {
  count: number;
  active: number;
  drawerOnFirst: boolean;
  select?: (index: number) => void;
  paint?: (paint: SwipeTabPaint | null, dragging: boolean) => void;
  peek?: (index: number) => TabPeekSource | null;
}

const screens: SwipeScreen[] = [];

export const registerSwipeScreen = (screen: SwipeScreen): (() => void) => {
  screens.push(screen);

  return () => {
    const index = screens.lastIndexOf(screen);
    if (index !== -1) screens.splice(index, 1);
  };
};

export const currentSwipeScreen = (): SwipeScreen | null =>
  screens[screens.length - 1] ?? null;

export type SwipeAction =
  | { kind: 'drawer' }
  | { kind: 'tab'; to: number }
  | { kind: 'back' }
  | null;

export const actionFor = (
  screen: SwipeScreen | null,
  drawerOpen: boolean,
  dx: number,
): SwipeAction => {
  if (drawerOpen) return dx < 0 ? { kind: 'drawer' } : null;
  if (!screen) return null;

  if (dx > 0) {
    if (screen.active > 0 && screen.select) {
      return { kind: 'tab', to: screen.active - 1 };
    }

    return screen.active === 0 && screen.drawerOnFirst
      ? { kind: 'drawer' }
      : null;
  }

  if (screen.select && screen.active < screen.count - 1) {
    return { kind: 'tab', to: screen.active + 1 };
  }

  return null;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const dragProgress = (
  base: number,
  dx: number,
  width: number = DRAWER_WIDTH,
): number => clamp(base + dx / width, 0, 1);

export const drawerProgress = (
  startOpen: boolean,
  dx: number,
  width: number = DRAWER_WIDTH,
): number => dragProgress(startOpen ? 1 : 0, dx, width);

export const drawerHeldOpensOnRelease = (
  progress: number,
  velocity: number,
): boolean =>
  Math.abs(velocity) >= DRAWER_FLICK_VELOCITY ? velocity > 0 : progress >= 0.5;

export const drawerOpensOnRelease = (
  startOpen: boolean,
  velocity: number,
  progress = 0.5,
): boolean => {
  if (startOpen && progress >= 1) return true;
  if (!startOpen && progress <= 0) return false;
  if (startOpen) return velocity >= DRAWER_FLICK_VELOCITY;

  return velocity > -DRAWER_FLICK_VELOCITY;
};

export const BACK_FLICK_VELOCITY = 0.3; // px/ms
export const backCommitsOnRelease = (progress: number, velocity: number): boolean => {
  if (velocity <= -BACK_FLICK_VELOCITY) return false;
  return velocity >= BACK_FLICK_VELOCITY || progress > 0.5;
};

export const tabCommitsOnRelease = (
  offset: number,
  width: number,
  velocity: number,
): boolean => {
  if (offset === 0 || width <= 0) return false;

  const sign = Math.sign(offset);
  if (Math.abs(offset) >= width * TAB_COMMIT_RATIO) {
    return Math.sign(velocity) !== -sign || Math.abs(velocity) < TAB_FLICK_VELOCITY;
  }

  return (
    Math.sign(velocity) === sign &&
    Math.abs(velocity) >= TAB_FLICK_VELOCITY &&
    Math.abs(offset) >= TAB_FLICK_MIN_PX
  );
};

export const tabOffset = (dx: number, direction: number): number =>
  direction < 0 ? Math.min(0, dx) : Math.max(0, dx);

export interface VelocitySample {
  x: number;
  t: number;
}

export const releaseVelocity = (samples: VelocitySample[]): number => {
  const last = samples[samples.length - 1];
  if (!last) return 0;

  const first =
    samples.find((sample) => last.t - sample.t <= VELOCITY_WINDOW_MS) ?? last;
  const dt = last.t - first.t;

  return dt > 0 ? (last.x - first.x) / dt : 0;
};

export const mixRect = (
  a: { left: number; width: number },
  b: { left: number; width: number },
  t: number,
) => ({
  left: a.left + (b.left - a.left) * t,
  width: a.width + (b.width - a.width) * t,
});
