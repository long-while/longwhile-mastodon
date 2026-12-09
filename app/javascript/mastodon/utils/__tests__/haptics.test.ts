import {
  HAPTIC_SWITCH_ID,
  ensureHapticSwitch,
  tickHaptic,
} from '../haptics';

describe('haptics', () => {
  afterEach(() => {
    document.getElementById(HAPTIC_SWITCH_ID)?.parentElement?.remove();
    Reflect.deleteProperty(window.navigator, 'vibrate');
  });

  it('vibrates briefly where the vibration API exists', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(window.navigator, 'vibrate', {
      configurable: true,
      value: vibrate,
    });

    tickHaptic();

    expect(vibrate).toHaveBeenCalledWith(8);
    expect(document.getElementById(HAPTIC_SWITCH_ID)).toBeNull();
  });

  it('toggles a hidden switch where there is no vibration API (iOS)', () => {
    Reflect.deleteProperty(window.navigator, 'vibrate');
    Object.defineProperty(window.navigator, 'vibrate', {
      configurable: true,
      value: undefined,
    });

    tickHaptic();

    const input = document.getElementById(HAPTIC_SWITCH_ID) as HTMLInputElement;
    expect(input.hasAttribute('switch')).toBe(true);
    expect(input.checked).toBe(true);
  });

  it('keeps a single switch in the document', () => {
    expect(ensureHapticSwitch()).toBe(ensureHapticSwitch());
    expect(document.querySelectorAll(`#${HAPTIC_SWITCH_ID}`)).toHaveLength(1);
  });
});
