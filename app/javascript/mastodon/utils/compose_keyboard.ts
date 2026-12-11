const PROXY_CLASS = 'lw-compose-keyboard-proxy';
const PROXY_TIMEOUT_MS = 1500;
const MOBILE_QUERY = '(max-width: 759px)';
const COARSE_QUERY = '(pointer: coarse)';

let proxy: HTMLTextAreaElement | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let holding = false;
let pending: HTMLElement | null = null;

const shouldPrime = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia(MOBILE_QUERY).matches &&
  window.matchMedia(COARSE_QUERY).matches;

const isComposeField = (el: EventTarget | null): el is HTMLElement =>
  el instanceof HTMLElement &&
  (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') &&
  el.closest('.lw-compose-page') !== null;

const handleFocusWhileHolding = (event: FocusEvent) => {
  if (!proxy || event.target === proxy || !isComposeField(event.target)) return;
  pending = event.target;
  proxy.focus({ preventScroll: true });
};

const stopHolding = () => {
  holding = false;
  pending = null;
  document.removeEventListener('focusin', handleFocusWhileHolding, true);
};

export const releaseComposeKeyboardProxy = (): void => {
  stopHolding();
  if (timer !== null) clearTimeout(timer);
  timer = null;
  const current = proxy;
  proxy = null;
  if (!current) return;
  if (document.activeElement === current) current.blur();
  current.remove();
};

const handleProxyBlur = (event: FocusEvent) => {
  if (holding && isComposeField(event.relatedTarget)) return;
  setTimeout(releaseComposeKeyboardProxy, 0);
};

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
    opacity: '0',
    caretColor: 'transparent',
    color: 'transparent',
    fontSize: '16px',
    border: '0',
    padding: '0',
    pointerEvents: 'none',
  });
  el.addEventListener('blur', handleProxyBlur);
  return el;
};

export const primeComposeKeyboard = (): void => {
  if (!shouldPrime()) return;

  releaseComposeKeyboardProxy();
  proxy = createProxy();
  document.body.appendChild(proxy);
  proxy.focus({ preventScroll: true });
  holding = true;
  document.addEventListener('focusin', handleFocusWhileHolding, true);
  timer = setTimeout(releaseComposeKeyboardProxy, PROXY_TIMEOUT_MS);
};

export const finishComposeKeyboardHold = (): void => {
  if (!holding) return;
  const target = pending;
  stopHolding();
  if (!target?.isConnected) return;
  target.focus({ preventScroll: true });
  setTimeout(releaseComposeKeyboardProxy, 0);
};
