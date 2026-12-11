import {
  SCROLL_TOP_JUMP_SCREENS,
  easeOutCubic,
  isRootTap,
  scrollTopStart,
} from '../scroll_to_top';

describe('scroll_to_top', () => {
  it('eases from 0 to 1 and clamps outside the range', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(2)).toBe(1);
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });

  it('jumps close before animating when far down', () => {
    expect(scrollTopStart(500, 800)).toBe(500);
    expect(scrollTopStart(20000, 800)).toBe(800 * SCROLL_TOP_JUMP_SCREENS);
  });

  it('treats only root screens as a re-tap', () => {
    expect(isRootTap('/home', ['/home', '/public'])).toBe(true);
    expect(isRootTap('/public/', ['/home', '/public'])).toBe(true);
    expect(isRootTap('/messages/12', ['/messages'])).toBe(false);
    expect(isRootTap('/search', [])).toBe(false);
  });
});
