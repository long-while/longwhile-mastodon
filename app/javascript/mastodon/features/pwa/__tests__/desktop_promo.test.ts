import {
  DESKTOP_PROMO_INTERVAL_MS,
  closeDesktopPromoRound,
  isMobileDevice,
  parseDesktopPromoState,
  readDesktopPromoState,
  shouldShowDesktopPromo,
} from '../desktop_promo';

const NOW = Date.UTC(2026, 11, 5);

const desktop = {
  installedMark: false,
  mobileDevice: false,
  mobileLayout: false,
};

beforeEach(() => {
  localStorage.clear();
});

describe('shouldShowDesktopPromo', () => {
  it('shows on a first desktop visit', () => {
    expect(
      shouldShowDesktopPromo({
        ...desktop,
        state: { rounds: 0, lastClosedAt: null },
        now: NOW,
      }),
    ).toBe(true);
  });

  it('waits three days after the user closes a round', () => {
    const state = { rounds: 1, lastClosedAt: NOW };

    expect(
      shouldShowDesktopPromo({
        ...desktop,
        state,
        now: NOW + DESKTOP_PROMO_INTERVAL_MS - 1,
      }),
    ).toBe(false);
    expect(
      shouldShowDesktopPromo({
        ...desktop,
        state,
        now: NOW + DESKTOP_PROMO_INTERVAL_MS,
      }),
    ).toBe(true);
  });

  it('stops after three rounds', () => {
    expect(
      shouldShowDesktopPromo({
        ...desktop,
        state: {
          rounds: 3,
          lastClosedAt: NOW - 10 * DESKTOP_PROMO_INTERVAL_MS,
        },
        now: NOW,
      }),
    ).toBe(false);
  });

  it('hides once the account has opened the installed app', () => {
    expect(
      shouldShowDesktopPromo({
        ...desktop,
        installedMark: true,
        state: { rounds: 0, lastClosedAt: null },
        now: NOW,
      }),
    ).toBe(false);
  });

  it('never shows on phones or in the mobile layout', () => {
    const state = { rounds: 0, lastClosedAt: null };

    expect(
      shouldShowDesktopPromo({
        ...desktop,
        mobileDevice: true,
        state,
        now: NOW,
      }),
    ).toBe(false);
    expect(
      shouldShowDesktopPromo({
        ...desktop,
        mobileLayout: true,
        state,
        now: NOW,
      }),
    ).toBe(false);
  });
});

describe('desktop promo storage', () => {
  it('counts each close and remembers when it happened', () => {
    closeDesktopPromoRound(NOW);
    const second = closeDesktopPromoRound(NOW + 1);

    expect(second).toEqual({ rounds: 2, lastClosedAt: NOW + 1 });
    expect(readDesktopPromoState()).toEqual(second);
  });

  it('treats broken stored values as a fresh start', () => {
    expect(parseDesktopPromoState('not json')).toEqual({
      rounds: 0,
      lastClosedAt: null,
    });
    expect(parseDesktopPromoState('{"rounds":-4,"lastClosedAt":"x"}')).toEqual({
      rounds: 0,
      lastClosedAt: null,
    });
  });
});

describe('isMobileDevice', () => {
  it('recognises iPhone, iPad and Android but not desktop browsers', () => {
    expect(
      isMobileDevice({ userAgent: 'Mozilla/5.0 (iPhone)', maxTouchPoints: 5 }),
    ).toBe(true);
    expect(
      isMobileDevice({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)',
        maxTouchPoints: 5,
      }),
    ).toBe(true);
    expect(
      isMobileDevice({
        userAgent: 'Mozilla/5.0 (Linux; Android 14)',
        maxTouchPoints: 5,
      }),
    ).toBe(true);
    expect(
      isMobileDevice({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        maxTouchPoints: 0,
      }),
    ).toBe(false);
  });
});
