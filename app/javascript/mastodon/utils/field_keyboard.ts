import { KEYBOARD_UP_MS } from 'mastodon/utils/keyboard_motion';

const PROXY_CLASS = 'lw-field-keyboard-proxy';
const KEYBOARD_MIN_HEIGHT = 100;
const GIVE_UP_MS = 1200;
const SETTLE_MS = KEYBOARD_UP_MS + 40;

let cancelCurrent: (() => void) | null = null;

const shouldHold = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(max-width: 759px)').matches &&
  window.matchMedia('(pointer: coarse)').matches;

const keyboardShown = (vv: VisualViewport) =>
  window.innerHeight - vv.height > KEYBOARD_MIN_HEIGHT;

const createProxy = (): HTMLTextAreaElement => {
  const el = document.createElement('textarea');
  el.className = PROXY_CLASS;
  el.setAttribute('aria-hidden', 'true');
  el.tabIndex = -1;
  Object.assign(el.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    width: '1px',
    height: '1px',
    padding: '0',
    border: '0',
    opacity: '0',
    fontSize: '16px',
    caretColor: 'transparent',
    color: 'transparent',
    pointerEvents: 'none',
  });
  return el;
};

const handOver = (field: HTMLTextAreaElement) => {
  if (!field.isConnected || field.disabled) return;
  field.focus({ preventScroll: true });
  const end = field.value.length;
  field.setSelectionRange(end, end);
};

export const focusFieldAboveKeyboard = (field: HTMLTextAreaElement): boolean => {
  const vv = window.visualViewport;
  if (!vv || !shouldHold() || document.activeElement === field || field.disabled) return false;
  cancelCurrent?.();

  const proxy = createProxy();
  document.body.appendChild(proxy);
  proxy.focus({ preventScroll: true });

  let settle: ReturnType<typeof setTimeout> | null = null;
  const finish = (focusField: boolean) => {
    if (settle !== null) clearTimeout(settle);
    clearTimeout(giveUp);
    vv.removeEventListener('resize', handleResize);
    proxy.removeEventListener('blur', handleBlur);
    cancelCurrent = null;
    if (focusField) handOver(field);
    setTimeout(() => {
      proxy.remove();
    }, 0);
  };
  const handleResize = () => {
    if (settle === null && keyboardShown(vv)) settle = setTimeout(finish, SETTLE_MS, true);
  };
  const handleBlur = () => {
    finish(false);
  };
  const giveUp = setTimeout(finish, GIVE_UP_MS, true);
  vv.addEventListener('resize', handleResize);
  proxy.addEventListener('blur', handleBlur);
  cancelCurrent = () => {
    finish(false);
  };
  handleResize();
  return true;
};

export const cancelFieldKeyboardHold = (): void => {
  cancelCurrent?.();
};
