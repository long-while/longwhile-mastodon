import {
  BOUNCE_MAX_PX,
  BOUNCE_TAU_MS,
  bounceOffset,
  edgeHitVelocity,
  isTouchFling,
} from '../edge_bounce';

describe('bounceOffset', () => {
  it('starts and ends at rest', () => {
    expect(bounceOffset(1, 0)).toBe(0);
    expect(bounceOffset(1, BOUNCE_TAU_MS * 7)).toBe(0);
  });

  it('peaks at tau in the direction of travel', () => {
    const peak = bounceOffset(0.6, BOUNCE_TAU_MS);
    expect(peak).toBeCloseTo((0.6 * BOUNCE_TAU_MS) / Math.E, 5);
    expect(bounceOffset(0.6, BOUNCE_TAU_MS / 2)).toBeLessThan(peak);
    expect(bounceOffset(0.6, BOUNCE_TAU_MS * 2)).toBeLessThan(peak);
    expect(bounceOffset(-0.6, BOUNCE_TAU_MS)).toBeCloseTo(-peak, 5);
  });

  it('caps a very fast hit', () => {
    expect(bounceOffset(20, BOUNCE_TAU_MS)).toBeCloseTo(BOUNCE_MAX_PX, 5);
  });
});

describe('edgeHitVelocity', () => {
  const max = 2000;

  it('reports the speed when momentum reaches the top', () => {
    const v = edgeHitVelocity({ y: 10, t: 0, velocity: -1.2 }, 0, 16, max);
    expect(v).toBeCloseTo(-1.2);
  });

  it('reports the speed when momentum reaches the bottom', () => {
    const v = edgeHitVelocity({ y: 1980, t: 0, velocity: 0.4 }, max, 16, max);
    expect(v).toBeCloseTo(1.25);
  });

  it('ignores scrolling away from an edge or staying there', () => {
    expect(edgeHitVelocity({ y: 0, t: 0, velocity: 0 }, 40, 16, max)).toBe(0);
    expect(edgeHitVelocity({ y: 0, t: 0, velocity: 0 }, 0, 16, max)).toBe(0);
    expect(edgeHitVelocity({ y: 500, t: 0, velocity: -1 }, 400, 16, max)).toBe(0);
  });

  it('never bounces at the bottom of a page that cannot scroll', () => {
    expect(edgeHitVelocity({ y: 0, t: 0, velocity: 0 }, 0, 16, 0)).toBe(0);
  });
});

describe('isTouchFling', () => {
  it('accepts a scroll shortly after a finger lift', () => {
    expect(isTouchFling(1000, 600, 990)).toBe(true);
  });

  it('rejects a scroll with no touch before it (programmatic scrollTo)', () => {
    expect(isTouchFling(1000, Number.NEGATIVE_INFINITY, 990)).toBe(false);
  });

  it('rejects a scroll long after the finger lifted', () => {
    expect(isTouchFling(5000, 600, 4990)).toBe(false);
  });

  it('rejects a jump after a pause in scrolling', () => {
    expect(isTouchFling(1000, 900, 300)).toBe(false);
  });
});
