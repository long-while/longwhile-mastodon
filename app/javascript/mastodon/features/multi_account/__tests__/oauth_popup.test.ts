import {
  OAUTH_POPUP_NAME,
  closeBlankOAuthPopup,
  isStandaloneDisplay,
  openBlankOAuthPopup,
} from '../oauth_popup';

const fakePopup = (href: string) => {
  const doc = document.implementation.createHTMLDocument('');

  return {
    closed: false,
    close: vi.fn(),
    location: { href },
    document: doc,
  } as unknown as Window & { close: ReturnType<typeof vi.fn> };
};

describe('oauth_popup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens the popup synchronously and shows a loading line', () => {
    const popup = fakePopup('about:blank');
    const open = vi.spyOn(window, 'open').mockReturnValue(popup);

    const result = openBlankOAuthPopup('Loading…');

    expect(result).toBe(popup);
    expect(open).toHaveBeenCalledWith(
      'about:blank',
      OAUTH_POPUP_NAME,
      expect.stringContaining('width=600'),
    );
    expect(popup.document.body.textContent).toBe('Loading…');
  });

  it('returns null when the browser blocks it', () => {
    vi.spyOn(window, 'open').mockReturnValue(null);

    expect(openBlankOAuthPopup('Loading…')).toBeNull();
  });

  it('closes a popup that never left the loading page', () => {
    const popup = fakePopup('about:blank');

    closeBlankOAuthPopup(popup);

    expect(popup.close).toHaveBeenCalled();
  });

  it('leaves a popup alone once the login screen is showing', () => {
    const popup = fakePopup('https://example.com/oauth/authorize?prompt=login');

    closeBlankOAuthPopup(popup);

    expect(popup.close).not.toHaveBeenCalled();
  });

  it('ignores a missing popup', () => {
    expect(() => {
      closeBlankOAuthPopup(null);
    }).not.toThrow();
  });

  describe('isStandaloneDisplay', () => {
    const nav = navigator as Navigator & { standalone?: boolean };

    const setStandalone = (value: boolean | undefined) => {
      Object.defineProperty(nav, 'standalone', { value, configurable: true });
    };

    const setDisplayMode = (matches: boolean) => {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: vi.fn((query: string) => ({
          matches: matches && query === '(display-mode: standalone)',
        })),
      });
    };

    afterEach(() => {
      setStandalone(undefined);
      setDisplayMode(false);
    });

    it('recognises the iOS Home Screen app', () => {
      setStandalone(true);
      setDisplayMode(false);

      expect(isStandaloneDisplay()).toBe(true);
    });

    it('recognises an installed app by its display mode (Android)', () => {
      setStandalone(undefined);
      setDisplayMode(true);

      expect(isStandaloneDisplay()).toBe(true);
    });

    it('treats a browser tab as not standalone', () => {
      setStandalone(undefined);
      setDisplayMode(false);

      expect(isStandaloneDisplay()).toBe(false);
    });

    it('treats a missing matchMedia as not standalone', () => {
      setStandalone(undefined);
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: undefined,
      });

      expect(isStandaloneDisplay()).toBe(false);
    });
  });
});
