import {
  SHEET_DISMISS_DISTANCE,
  SWIPE_MAX_OVERSHOOT,
  SWIPE_REVEAL_DISTANCE,
  resolveSwipeOffset,
  shouldDismissSheet,
  shouldStayRevealed,
} from '../account_sheet_swipe';

describe('resolveSwipeOffset', () => {
  it('reveals the 88px action exactly, following the finger one to one', () => {
    expect(SWIPE_REVEAL_DISTANCE).toBe(88);
    expect(resolveSwipeOffset(-40)).toBe(-40);
    expect(resolveSwipeOffset(-88)).toBe(-88);
  });

  it('never moves the row to the right of its resting place', () => {
    expect(resolveSwipeOffset(30)).toBe(0);
    expect(resolveSwipeOffset(0)).toBe(0);
  });

  it('rubber-bands beyond the action width and stops at the overshoot cap', () => {
    const pulled = resolveSwipeOffset(-108);
    expect(pulled).toBeLessThan(-88);
    expect(pulled).toBeGreaterThan(-108);
    expect(resolveSwipeOffset(-1000)).toBe(
      -SWIPE_REVEAL_DISTANCE - SWIPE_MAX_OVERSHOOT,
    );
  });
});

describe('shouldStayRevealed', () => {
  it('keeps the action open past 40% and closes it before that', () => {
    expect(shouldStayRevealed(-36)).toBe(true);
    expect(shouldStayRevealed(-35)).toBe(false);
    expect(shouldStayRevealed(0)).toBe(false);
  });
});

describe('shouldDismissSheet', () => {
  it('dismisses on a long pull or a fast flick, not on a short slow one', () => {
    expect(shouldDismissSheet(SHEET_DISMISS_DISTANCE + 1, 0)).toBe(true);
    expect(shouldDismissSheet(20, 0.9)).toBe(true);
    expect(shouldDismissSheet(40, 0.1)).toBe(false);
  });
});
