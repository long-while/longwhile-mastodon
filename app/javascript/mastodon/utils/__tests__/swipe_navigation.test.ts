import {
  actionFor,
  currentSwipeScreen,
  drawerOpensOnRelease,
  drawerProgress,
  mixRect,
  registerSwipeScreen,
  releaseVelocity,
  tabCommitsOnRelease,
  tabOffset,
} from '../swipe_navigation';
import type { SwipeScreen } from '../swipe_navigation';

const tabs = (active: number, count = 3): SwipeScreen => ({
  count,
  active,
  drawerOnFirst: true,
  select: vi.fn(),
});

describe('actionFor', () => {
  it('opens the drawer from the first tab and moves forward to the left', () => {
    expect(actionFor(tabs(0), false, 20)).toEqual({ kind: 'drawer' });
    expect(actionFor(tabs(0), false, -20)).toEqual({ kind: 'tab', to: 1 });
  });

  it('goes to the previous tab instead of the drawer on later tabs', () => {
    expect(actionFor(tabs(1), false, 20)).toEqual({ kind: 'tab', to: 0 });
    expect(actionFor(tabs(2), false, -20)).toBeNull();
  });

  it('only closes an open drawer, and only with a left swipe', () => {
    expect(actionFor(tabs(1), true, -20)).toEqual({ kind: 'drawer' });
    expect(actionFor(tabs(1), true, 20)).toBeNull();
  });

  it('opens the drawer on a screen without tabs, and does nothing without a screen', () => {
    const plain = { count: 1, active: 0, drawerOnFirst: true };
    expect(actionFor(plain, false, 20)).toEqual({ kind: 'drawer' });
    expect(actionFor(plain, false, -20)).toBeNull();
    expect(actionFor(null, false, 20)).toBeNull();
  });
});

describe('drawer release', () => {
  it('follows the finger within the drawer width', () => {
    expect(drawerProgress(false, 142.5)).toBe(0.5);
    expect(drawerProgress(false, 900)).toBe(1);
    expect(drawerProgress(true, -900)).toBe(0);
  });

  it('snaps to where the gesture was heading unless flicked back', () => {
    expect(drawerOpensOnRelease(false, 0)).toBe(true);
    expect(drawerOpensOnRelease(false, -0.5)).toBe(false);
    expect(drawerOpensOnRelease(true, 0)).toBe(false);
    expect(drawerOpensOnRelease(true, 0.5)).toBe(true);
  });

  it('keeps the starting state when the finger came all the way back', () => {
    expect(drawerOpensOnRelease(false, -0.1, 0)).toBe(false);
    expect(drawerOpensOnRelease(false, -0.1, 0.2)).toBe(true);
    expect(drawerOpensOnRelease(true, 0.1, 1)).toBe(true);
    expect(drawerOpensOnRelease(true, 0.1, 0.8)).toBe(false);
  });
});

describe('tab release', () => {
  it('commits past half the width or on a flick', () => {
    expect(tabCommitsOnRelease(-200, 390, 0)).toBe(true);
    expect(tabCommitsOnRelease(-60, 390, -0.6)).toBe(true);
    expect(tabCommitsOnRelease(-60, 390, 0)).toBe(false);
  });

  it('cancels when flicked back even past half', () => {
    expect(tabCommitsOnRelease(-200, 390, 0.6)).toBe(false);
  });

  it('does not follow the finger toward a missing tab', () => {
    expect(tabOffset(30, -1)).toBe(0);
    expect(tabOffset(-30, -1)).toBe(-30);
  });
});

describe('helpers', () => {
  it('measures velocity over the last 100ms', () => {
    expect(
      releaseVelocity([
        { x: 0, t: 0 },
        { x: 100, t: 200 },
        { x: 150, t: 250 },
      ]),
    ).toBe(1);
    expect(releaseVelocity([])).toBe(0);
  });

  it('mixes two rects', () => {
    expect(mixRect({ left: 0, width: 10 }, { left: 100, width: 30 }, 0.5)).toEqual({
      left: 50,
      width: 20,
    });
  });

  it('lets the latest screen win and restores the previous one', () => {
    const a = tabs(0);
    const b = tabs(1);
    const offA = registerSwipeScreen(a);
    const offB = registerSwipeScreen(b);
    expect(currentSwipeScreen()).toBe(b);
    offB();
    expect(currentSwipeScreen()).toBe(a);
    offA();
    expect(currentSwipeScreen()).toBeNull();
  });
});
