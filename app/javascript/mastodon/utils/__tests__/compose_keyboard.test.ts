import {
  finishComposeKeyboardHold,
  primeComposeKeyboard,
  releaseComposeKeyboardProxy,
} from '../compose_keyboard';

const PROXY = '.lw-compose-keyboard-proxy';

const mockMedia = (matches: boolean) => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
};

describe('primeComposeKeyboard', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    releaseComposeKeyboardProxy();
    window.matchMedia = originalMatchMedia;
    vi.useRealTimers();
  });

  it('focuses a hidden field on a touch phone so the keyboard rises with the tap', () => {
    mockMedia(true);

    primeComposeKeyboard();

    const proxy = document.querySelector<HTMLTextAreaElement>(PROXY);
    expect(proxy).not.toBeNull();
    expect(document.activeElement).toBe(proxy);
  });

  it('does nothing on a wide or mouse screen', () => {
    mockMedia(false);

    primeComposeKeyboard();

    expect(document.querySelector(PROXY)).toBeNull();
  });

  it('removes the hidden field once the real input takes focus', () => {
    mockMedia(true);
    primeComposeKeyboard();

    const real = document.createElement('textarea');
    document.body.appendChild(real);
    real.focus();
    vi.runOnlyPendingTimers();

    expect(document.querySelector(PROXY)).toBeNull();
    expect(document.activeElement).toBe(real);
    real.remove();
  });

  it('drops the keyboard if the composer never shows up', () => {
    mockMedia(true);
    primeComposeKeyboard();

    vi.advanceTimersByTime(2000);

    expect(document.querySelector(PROXY)).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('keeps the keyboard on the hidden field while the sheet slides up, then hands it over', () => {
    mockMedia(true);
    primeComposeKeyboard();
    const proxy = document.querySelector<HTMLTextAreaElement>(PROXY);

    const page = document.createElement('div');
    page.className = 'lw-compose-page';
    const real = document.createElement('textarea');
    page.appendChild(real);
    document.body.appendChild(page);

    real.focus();
    expect(document.activeElement).toBe(proxy);
    expect(document.querySelector(PROXY)).not.toBeNull();

    finishComposeKeyboardHold();
    expect(document.activeElement).toBe(real);
    vi.runOnlyPendingTimers();
    expect(document.querySelector(PROXY)).toBeNull();
    page.remove();
  });
});
