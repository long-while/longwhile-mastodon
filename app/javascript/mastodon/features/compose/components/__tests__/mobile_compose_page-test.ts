import {
  INPUT_VISIBLE_PX,
  inputVisibleScroll,
  snapTarget,
} from '../mobile_compose_page';

describe('mobile compose page scroll stops', () => {
  it('snaps only between the two stops, to the nearer one', () => {
    expect(snapTarget(0, 400)).toBeNull();
    expect(snapTarget(400, 400)).toBeNull();
    expect(snapTarget(500, 400)).toBeNull();
    expect(snapTarget(150, 400)).toBe(0);
    expect(snapTarget(250, 400)).toBe(400);
    expect(snapTarget(100, 0)).toBeNull();
  });

  it('scrolls just enough to show the input, never past the reply stop', () => {
    expect(inputVisibleScroll(200, 600, 180)).toBe(0);
    expect(inputVisibleScroll(700, 400, 680)).toBe(700 + INPUT_VISIBLE_PX - 400);
    expect(inputVisibleScroll(2000, 400, 1480)).toBe(1480);
  });
});
