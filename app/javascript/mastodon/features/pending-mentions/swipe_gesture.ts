export const EDGE_GUARD_PX = 20;
export const SLOP_PX = 10;
export const DOMINANCE = 1.5;
export const DISMISS_RATIO = 0.4;
export const MIN_DISMISS_PX = 96;
export const FLICK_VELOCITY = 0.5;
export const FLICK_MIN_PX = 40;

export type GestureAxis = 'pending' | 'horizontal' | 'vertical';

export const isEdgeStart = (
  x: number,
  viewportWidth: number,
  guard: number = EDGE_GUARD_PX,
): boolean => x < guard || x > viewportWidth - guard;

export const classifyGesture = (dx: number, dy: number): GestureAxis => {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);

  if (ax < SLOP_PX && ay < SLOP_PX) return 'pending';
  if (ax >= ay * DOMINANCE) return 'horizontal';

  return 'vertical';
};

export const clampOffset = (dx: number, width: number): number => {
  if (dx >= 0) return 0;

  return Math.max(dx, -width);
};

export const dismissThreshold = (width: number): number =>
  Math.max(width * DISMISS_RATIO, MIN_DISMISS_PX);

export const shouldDismiss = (
  offset: number,
  width: number,
  velocity: number,
): boolean => {
  if (offset >= 0 || width <= 0) return false;
  if (-offset >= dismissThreshold(width)) return true;

  return -velocity >= FLICK_VELOCITY && -offset >= FLICK_MIN_PX;
};

export const isArmed = (offset: number, width: number): boolean =>
  width > 0 && -offset >= dismissThreshold(width);
