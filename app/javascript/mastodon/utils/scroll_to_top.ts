import { prefersReducedMotion } from 'mastodon/features/ui/util/tab_slide';

export const SCROLL_TOP_DURATION_MS = 420;
export const SCROLL_TOP_JUMP_SCREENS = 2;

export const easeOutCubic = (t: number): number => 1 - (1 - Math.min(Math.max(t, 0), 1)) ** 3;

export const scrollTopStart = (y: number, viewport: number): number =>
  Math.min(y, viewport * SCROLL_TOP_JUMP_SCREENS);

let cancelRunning: (() => void) | null = null;

export const smoothScrollToTop = (): void => {
  cancelRunning?.();

  const y = window.scrollY;
  if (y <= 0) return;

  if (prefersReducedMotion()) {
    window.scrollTo(0, 0);
    return;
  }

  const from = scrollTopStart(y, window.innerHeight);
  if (from < y) window.scrollTo(0, from);

  const startedAt = performance.now();
  let frame: number | null = null;

  const stop = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('wheel', stop);
    if (cancelRunning === stop) cancelRunning = null;
  };

  const step = (now: number) => {
    const progress = (now - startedAt) / SCROLL_TOP_DURATION_MS;
    window.scrollTo(0, Math.round(from * (1 - easeOutCubic(progress))));

    if (progress >= 1) {
      stop();
      return;
    }

    frame = requestAnimationFrame(step);
  };

  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('wheel', stop, { passive: true });
  cancelRunning = stop;
  frame = requestAnimationFrame(step);
};

export const isRootTap = (pathname: string, rootPaths: readonly string[]): boolean =>
  rootPaths.includes(pathname.replace(/\/+$/, '') || '/');
