const STORAGE_KEY = 'lw-kbdebug';
const PARAM = 'kbdebug';

const readFlag = (): boolean => {
  try {
    const url = new URL(window.location.href);
    const param = url.searchParams.get(PARAM);
    if (param !== null) {
      if (param === '1') window.localStorage.setItem(STORAGE_KEY, '1');
      else window.localStorage.removeItem(STORAGE_KEY);
      url.searchParams.delete(PARAM);
      window.history.replaceState(window.history.state, '', url.toString());
    }
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

const describeElement = (el: Element | null): string => {
  if (!el) return '-';
  const first = typeof el.className === 'string' ? el.className.split(' ')[0] : '';
  return first ? `${el.tagName.toLowerCase()}.${first}` : el.tagName.toLowerCase();
};

const describe = (): string => {
  const vv = window.visualViewport;
  const lines = [
    `inner ${window.innerHeight}`,
    `vv h ${vv ? Math.round(vv.height) : '-'} top ${vv ? Math.round(vv.offsetTop) : '-'}`,
    `vv pageTop ${vv ? Math.round(vv.pageTop) : '-'} scale ${vv ? vv.scale.toFixed(2) : '-'}`,
    `scrollY ${Math.round(window.scrollY)} docH ${document.documentElement.scrollHeight}`,
    `focus ${describeElement(document.activeElement)}`,
  ];
  return lines.join('\n');
};

export const mountKeyboardDebug = (): (() => void) => {
  if (!readFlag()) return () => undefined;

  const box = document.createElement('pre');
  box.setAttribute('aria-hidden', 'true');
  Object.assign(box.style, {
    position: 'fixed',
    top: '4px',
    right: '4px',
    zIndex: '2147483647',
    margin: '0',
    padding: '4px 6px',
    font: '11px/1.3 ui-monospace, monospace',
    color: '#fff',
    background: 'rgba(0, 0, 0, 0.72)',
    borderRadius: '4px',
    pointerEvents: 'none',
    whiteSpace: 'pre',
  });
  document.body.appendChild(box);

  let frame = 0;
  const update = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      box.textContent = describe();
    });
  };
  update();
  const vv = window.visualViewport;
  vv?.addEventListener('resize', update);
  vv?.addEventListener('scroll', update);
  window.addEventListener('scroll', update, { passive: true });
  document.addEventListener('focusin', update);
  const interval = setInterval(update, 250);

  return () => {
    clearInterval(interval);
    if (frame) cancelAnimationFrame(frame);
    vv?.removeEventListener('resize', update);
    vv?.removeEventListener('scroll', update);
    window.removeEventListener('scroll', update);
    document.removeEventListener('focusin', update);
    box.remove();
  };
};
