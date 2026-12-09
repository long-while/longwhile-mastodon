import {
  canOfferInstall,
  captureInstallPrompt,
  countVisit,
  currentInstallMode,
  detectInstallMode,
  dismissInstallBanner,
  isInstallBannerDismissed,
  promptInstall,
  resetInstallPromptForTests,
  shouldShowInstallBanner,
  shouldShowPushHint,
  subscribeInstall,
} from '../install_prompt';
import type { PlatformSnapshot } from '../install_prompt';

const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP_MODE =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

const snapshot = (overrides: Partial<PlatformSnapshot>): PlatformSnapshot => ({
  userAgent: ANDROID_CHROME,
  maxTouchPoints: 5,
  standalone: false,
  hasDeferredPrompt: false,
  installedHere: false,
  ...overrides,
});

describe('detectInstallMode', () => {
  it('shows nothing when already running as an installed app', () => {
    expect(
      detectInstallMode(
        snapshot({ standalone: true, hasDeferredPrompt: true }),
      ),
    ).toBe('installed');
    expect(
      detectInstallMode(
        snapshot({ userAgent: IPHONE_SAFARI, standalone: true }),
      ),
    ).toBe('installed');
  });

  it('uses the native prompt when Chrome offered one', () => {
    expect(detectInstallMode(snapshot({ hasDeferredPrompt: true }))).toBe(
      'prompt',
    );
  });

  it('trusts a fresh prompt over an old "installed here" flag (app was removed)', () => {
    expect(
      detectInstallMode(
        snapshot({ hasDeferredPrompt: true, installedHere: true }),
      ),
    ).toBe('prompt');
  });

  it('guides iPhone and iPad (which claims to be a Mac) through the share sheet', () => {
    expect(detectInstallMode(snapshot({ userAgent: IPHONE_SAFARI }))).toBe(
      'ios',
    );
    expect(
      detectInstallMode(
        snapshot({
          userAgent: IPAD_DESKTOP_MODE,
          maxTouchPoints: 5,
        }),
      ),
    ).toBe('ios');
  });

  it('does not treat a real Mac as iOS', () => {
    expect(
      detectInstallMode(
        snapshot({
          userAgent: IPAD_DESKTOP_MODE,
          maxTouchPoints: 0,
        }),
      ),
    ).toBe('unavailable');
  });

  it('remembers an install made from this browser', () => {
    expect(detectInstallMode(snapshot({ installedHere: true }))).toBe(
      'installed',
    );
  });

  it('only offers install for prompt and ios', () => {
    expect(canOfferInstall('prompt')).toBe(true);
    expect(canOfferInstall('ios')).toBe(true);
    expect(canOfferInstall('installed')).toBe(false);
    expect(canOfferInstall('unavailable')).toBe(false);
  });
});

describe('shouldShowInstallBanner', () => {
  it('skips the very first visit and stops after the sixth', () => {
    const base = { mode: 'prompt' as const, dismissed: false };

    expect(shouldShowInstallBanner({ ...base, visits: 1 })).toBe(false);
    expect(shouldShowInstallBanner({ ...base, visits: 2 })).toBe(true);
    expect(shouldShowInstallBanner({ ...base, visits: 6 })).toBe(true);
    expect(shouldShowInstallBanner({ ...base, visits: 7 })).toBe(false);
  });

  it('never comes back once dismissed', () => {
    expect(
      shouldShowInstallBanner({ mode: 'ios', dismissed: true, visits: 3 }),
    ).toBe(false);
  });

  it('is hidden when there is nothing to install', () => {
    expect(
      shouldShowInstallBanner({
        mode: 'installed',
        dismissed: false,
        visits: 3,
      }),
    ).toBe(false);
    expect(
      shouldShowInstallBanner({
        mode: 'unavailable',
        dismissed: false,
        visits: 3,
      }),
    ).toBe(false);
  });
});

describe('shouldShowPushHint', () => {
  const base = {
    standalone: true,
    pushSupported: true,
    permission: 'default' as const,
    dismissed: false,
  };

  it('nudges a freshly installed app that has not asked for permission yet', () => {
    expect(shouldShowPushHint(base)).toBe(true);
  });

  it('stays quiet in a browser tab (iOS cannot push there)', () => {
    expect(shouldShowPushHint({ ...base, standalone: false })).toBe(false);
  });

  it('stays quiet once permission was granted or denied, or dismissed', () => {
    expect(shouldShowPushHint({ ...base, permission: 'granted' })).toBe(false);
    expect(shouldShowPushHint({ ...base, permission: 'denied' })).toBe(false);
    expect(shouldShowPushHint({ ...base, dismissed: true })).toBe(false);
    expect(shouldShowPushHint({ ...base, pushSupported: false })).toBe(false);
  });
});

describe('visit counting and dismissal storage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('counts one visit per browser session', () => {
    expect(countVisit()).toBe(1);
    expect(countVisit()).toBe(1);

    sessionStorage.clear();
    expect(countVisit()).toBe(2);
  });

  it('persists the dismissal', () => {
    expect(isInstallBannerDismissed()).toBe(false);
    dismissInstallBanner();
    expect(isInstallBannerDismissed()).toBe(true);
  });
});

describe('beforeinstallprompt capture', () => {
  beforeEach(() => {
    resetInstallPromptForTests();
    localStorage.clear();
  });

  const fireInstallPrompt = (outcome: 'accepted' | 'dismissed') => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    const prompt = vi.fn(() => Promise.resolve());
    Object.assign(event, {
      prompt,
      userChoice: Promise.resolve({ outcome }),
    });
    window.dispatchEvent(event);

    return { event, prompt };
  };

  it('keeps the event, suppresses the mini-infobar and notifies listeners', () => {
    captureInstallPrompt();
    const listener = vi.fn();
    subscribeInstall(listener);

    const { event } = fireInstallPrompt('accepted');

    expect(event.defaultPrevented).toBe(true);
    expect(listener).toHaveBeenCalled();
    expect(currentInstallMode()).toBe('prompt');
  });

  it('uses the event only once', async () => {
    captureInstallPrompt();
    const { prompt } = fireInstallPrompt('dismissed');

    await expect(promptInstall()).resolves.toBe('dismissed');
    expect(prompt).toHaveBeenCalledTimes(1);
    await expect(promptInstall()).resolves.toBe('unavailable');
  });

  it('marks the app installed after appinstalled', () => {
    captureInstallPrompt();
    fireInstallPrompt('accepted');
    window.dispatchEvent(new Event('appinstalled'));

    expect(currentInstallMode()).toBe('installed');
  });
});
