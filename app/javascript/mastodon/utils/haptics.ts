export const HAPTIC_SWITCH_ID = 'lw-haptic-switch';

const VIBRATE_MS = 8;

export const canVibrate = (): boolean =>
  typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

const hide = (el: HTMLElement) => {
  Object.assign(el.style, {
    position: 'fixed',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    opacity: '0',
    pointerEvents: 'none',
  });
};

export const ensureHapticSwitch = (): HTMLLabelElement | null => {
  if (typeof document === 'undefined') return null;

  const existing = document.getElementById(HAPTIC_SWITCH_ID);
  if (existing?.parentElement instanceof HTMLLabelElement) {
    return existing.parentElement;
  }

  const label = document.createElement('label');
  const input = document.createElement('input');

  input.type = 'checkbox';
  input.id = HAPTIC_SWITCH_ID;
  input.tabIndex = -1;
  input.setAttribute('switch', '');
  input.setAttribute('aria-hidden', 'true');
  label.setAttribute('aria-hidden', 'true');
  hide(label);
  label.appendChild(input);
  document.body.appendChild(label);

  return label;
};

export const tickHaptic = (): void => {
  if (canVibrate()) {
    try {
      navigator.vibrate(VIBRATE_MS);
    } catch {}
    return;
  }

  ensureHapticSwitch()?.click();
};
