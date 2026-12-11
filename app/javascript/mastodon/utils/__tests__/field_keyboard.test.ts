import {
  cancelFieldKeyboardHold,
  focusFieldAboveKeyboard,
} from '../field_keyboard';

const PROXY = '.lw-field-keyboard-proxy';

class FakeViewport extends EventTarget {
  height = 800;
  offsetTop = 0;
  scale = 1;
}

describe('focusFieldAboveKeyboard', () => {
  const originalMatchMedia = window.matchMedia;
  const originalViewport = window.visualViewport;
  let vv: FakeViewport;
  let field: HTMLTextAreaElement;

  const mockMedia = (matches: boolean) => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vv = new FakeViewport();
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    field = document.createElement('textarea');
    field.value = 'hello';
    document.body.appendChild(field);
  });

  afterEach(() => {
    cancelFieldKeyboardHold();
    vi.runOnlyPendingTimers();
    field.remove();
    window.matchMedia = originalMatchMedia;
    Object.defineProperty(window, 'visualViewport', { value: originalViewport, configurable: true });
    vi.useRealTimers();
  });

  it('holds the keyboard on a field at the top until the keyboard has risen', () => {
    mockMedia(true);

    expect(focusFieldAboveKeyboard(field)).toBe(true);
    expect(document.activeElement).toBe(document.querySelector(PROXY));

    vv.height = 440;
    vv.dispatchEvent(new Event('resize'));
    expect(document.activeElement).not.toBe(field);

    vi.advanceTimersByTime(500);
    expect(document.activeElement).toBe(field);
    expect(field.selectionStart).toBe(5);
    vi.runOnlyPendingTimers();
    expect(document.querySelector(PROXY)).toBeNull();
  });

  it('leaves wide or mouse screens to the browser', () => {
    mockMedia(false);

    expect(focusFieldAboveKeyboard(field)).toBe(false);
    expect(document.querySelector(PROXY)).toBeNull();
  });

  it('does nothing when the field already has focus', () => {
    mockMedia(true);
    field.focus();

    expect(focusFieldAboveKeyboard(field)).toBe(false);
  });

  it('hands over anyway when no keyboard appears', () => {
    mockMedia(true);
    focusFieldAboveKeyboard(field);

    vi.advanceTimersByTime(1300);
    expect(document.activeElement).toBe(field);
  });

  it('gives up without focusing the field when the hold is cancelled', () => {
    mockMedia(true);
    focusFieldAboveKeyboard(field);

    cancelFieldKeyboardHold();
    vi.runOnlyPendingTimers();
    expect(document.activeElement).not.toBe(field);
    expect(document.querySelector(PROXY)).toBeNull();
  });
});
