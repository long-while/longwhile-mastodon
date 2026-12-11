import { BACK_FLICK_VELOCITY, backCommitsOnRelease } from '../swipe_navigation';

describe('back swipe release', () => {
  it('commits past half the width or on a rightward flick', () => {
    expect(backCommitsOnRelease(0.6, 0)).toBe(true);
    expect(backCommitsOnRelease(0.2, 0)).toBe(false);
    expect(backCommitsOnRelease(0.1, BACK_FLICK_VELOCITY)).toBe(true);
  });

  it('returns on a leftward flick even past half', () => {
    expect(backCommitsOnRelease(0.8, -BACK_FLICK_VELOCITY)).toBe(false);
  });
});
