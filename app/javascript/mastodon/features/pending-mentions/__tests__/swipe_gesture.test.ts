import {
  classifyGesture,
  clampOffset,
  dismissThreshold,
  isArmed,
  isEdgeStart,
  shouldDismiss,
} from '../swipe_gesture';

describe('isEdgeStart', () => {
  it('ignores touches that start inside the iOS back-gesture strip', () => {
    expect(isEdgeStart(0, 390)).toBe(true);
    expect(isEdgeStart(19, 390)).toBe(true);
    expect(isEdgeStart(20, 390)).toBe(false);
  });

  it('ignores the right edge too (Safari forward gesture)', () => {
    expect(isEdgeStart(371, 390)).toBe(true);
    expect(isEdgeStart(370, 390)).toBe(false);
  });

  it('accepts touches in the middle of the screen', () => {
    expect(isEdgeStart(200, 390)).toBe(false);
  });
});

describe('classifyGesture', () => {
  it('waits until the finger has moved past the slop', () => {
    expect(classifyGesture(-5, 3)).toBe('pending');
    expect(classifyGesture(9, -9)).toBe('pending');
  });

  it('locks horizontally only when horizontal movement dominates', () => {
    expect(classifyGesture(-30, 5)).toBe('horizontal');
    expect(classifyGesture(-15, 10)).toBe('horizontal');
  });

  it('leaves diagonal and vertical moves to the browser scroll', () => {
    expect(classifyGesture(-14, 10)).toBe('vertical');
    expect(classifyGesture(-20, 20)).toBe('vertical');
    expect(classifyGesture(2, 40)).toBe('vertical');
    expect(classifyGesture(0, -12)).toBe('vertical');
  });
});

describe('clampOffset', () => {
  it('only moves left, never past the item width', () => {
    expect(clampOffset(30, 390)).toBe(0);
    expect(clampOffset(-50, 390)).toBe(-50);
    expect(clampOffset(-500, 390)).toBe(-390);
  });
});

describe('shouldDismiss', () => {
  it('uses 40% of the width, but at least 96px', () => {
    expect(dismissThreshold(390)).toBe(156);
    expect(dismissThreshold(200)).toBe(96);
  });

  it('dismisses when released past the threshold', () => {
    expect(shouldDismiss(-156, 390, 0)).toBe(true);
    expect(shouldDismiss(-300, 390, 0.2)).toBe(true);
  });

  it('snaps back on a short, slow swipe', () => {
    expect(shouldDismiss(-155, 390, 0)).toBe(false);
    expect(shouldDismiss(-60, 390, -0.2)).toBe(false);
  });

  it('dismisses a fast leftward flick even if short', () => {
    expect(shouldDismiss(-60, 390, -0.8)).toBe(true);
  });

  it('does not count a tiny flick or a rightward movement', () => {
    expect(shouldDismiss(-20, 390, -2)).toBe(false);
    expect(shouldDismiss(0, 390, -2)).toBe(false);
  });

  it('never dismisses a zero-width item', () => {
    expect(shouldDismiss(-100, 0, -2)).toBe(false);
  });
});

describe('isArmed', () => {
  it('turns on at the same point as the release threshold', () => {
    expect(isArmed(-155, 390)).toBe(false);
    expect(isArmed(-156, 390)).toBe(true);
  });
});
