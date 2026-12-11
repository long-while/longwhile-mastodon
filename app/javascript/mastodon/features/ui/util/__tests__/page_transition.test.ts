import {
  PARALLAX,
  isStateOnlyReplace,
  SCRIM_MAX,
  layerOffsets,
  shouldSlideIn,
  updateStack,
} from '../page_transition';

describe('page transition', () => {
  it('slides only into sub screens, not between bottom bar roots or into compose', () => {
    expect(shouldSlideIn('/home', '/@alice/123')).toBe(true);
    expect(shouldSlideIn('/home', '/bookmarks')).toBe(true);
    expect(shouldSlideIn('/home', '/notifications')).toBe(false);
    expect(shouldSlideIn('/home', '/home')).toBe(false);
    expect(shouldSlideIn('/home', '/publish')).toBe(false);
    expect(shouldSlideIn('/publish', '/home')).toBe(false);
  });

  it('keeps the entry below the same across replace, so the underlay is where back goes', () => {
    const keys = ['home'];
    updateStack(keys, 'PUSH', 'a');
    updateStack(keys, 'REPLACE', 'b');
    updateStack(keys, 'REPLACE', 'c');
    expect(keys).toEqual(['home', 'c']);
    updateStack(keys, 'POP', 'home');
    expect(keys).toEqual(['home']);
    updateStack(keys, 'POP', 'unknown');
    expect(keys).toEqual(['home', 'unknown']);
  });

  it('parallaxes the lower page and fades the scrim with progress', () => {
    const covered = layerOffsets(0, 400);
    expect(covered.top).toBe(0);
    expect(covered.under).toBe(-PARALLAX * 400);
    expect(covered.scrim).toBe(SCRIM_MAX);

    const gone = layerOffsets(1, 400);
    expect(gone.top).toBe(399);
    expect(gone.under === 0).toBe(true);
    expect(gone.scrim).toBe(0);
  });

  it('ignores a replace that only rewrites state on the same path', () => {
    expect(isStateOnlyReplace('REPLACE', '/@a/1', '/@a/1')).toBe(true);
    expect(isStateOnlyReplace('REPLACE', '/@a/1', '/@a/2')).toBe(false);
    expect(isStateOnlyReplace('PUSH', '/@a/1', '/@a/1')).toBe(false);
  });
});
