import { prefersReducedMotion } from 'mastodon/features/ui/util/tab_slide';

export const BOUNCE_TAU_MS = 110;
export const BOUNCE_MAX_PX = 72;
const BOUNCE_END_MS = BOUNCE_TAU_MS * 7;
export const BOUNCE_MIN_SPEED = 0.25;

export const bounceOffset = (velocity: number, t: number): number => {
  if (t <= 0 || t >= BOUNCE_END_MS) return 0;

  const peak = Math.abs(velocity) * (BOUNCE_TAU_MS / Math.E);
  const scale = peak > BOUNCE_MAX_PX ? BOUNCE_MAX_PX / peak : 1;

  return velocity * t * Math.exp(-t / BOUNCE_TAU_MS) * scale;
};

export const FLING_WINDOW_MS = 1500;
export const FLING_GAP_MS = 120;

export const isTouchFling = (
  now: number,
  lastTouchEnd: number,
  prevScrollAt: number,
): boolean =>
  now - lastTouchEnd <= FLING_WINDOW_MS && now - prevScrollAt <= FLING_GAP_MS;

const BLOCKING_CLASSES = ['lw-drawer-active', 'lw-tab-swiping'];

const canBounce = (page: HTMLElement): boolean => {
  if (page.style.transform && !page.dataset.lwBounce) return false;
  if (document.body.classList.contains('with-modals--active')) return false;
  if (prefersReducedMotion()) return false;

  return !BLOCKING_CLASSES.some((name) =>
    document.documentElement.classList.contains(name),
  );
};

const maxScrollY = () =>
  Math.max(document.documentElement.scrollHeight - window.innerHeight, 0);

interface Sample {
  y: number;
  t: number;
  velocity: number;
}

export const edgeHitVelocity = (
  prev: Sample,
  y: number,
  t: number,
  max: number,
): number => {
  const dt = Math.max(t - prev.t, 1);
  const step = (y - prev.y) / dt;
  const pick = (v: number) => (Math.abs(v) > Math.abs(step) ? v : step);

  if (y <= 0 && prev.y > 0 && step < 0) return pick(Math.min(prev.velocity, 0));
  if (max > 0 && y >= max && prev.y < max && step > 0)
    return pick(Math.max(prev.velocity, 0));
  return 0;
};

const runBounce = (page: HTMLElement, velocity: number) => {
  const sign = -1;
  const start = performance.now();
  let frame = 0;

  const stop = () => {
    cancelAnimationFrame(frame);
    page.style.transform = '';
    page.style.transition = '';
    delete page.dataset.lwBounce;
  };

  const step = (now: number) => {
    const offset = bounceOffset(velocity, now - start) * sign;
    if (offset === 0 && now - start > 0) {
      stop();
      return;
    }
    page.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;
    frame = requestAnimationFrame(step);
  };

  page.dataset.lwBounce = '1';
  page.style.transition = 'none';
  frame = requestAnimationFrame(step);

  return stop;
};

export const installEdgeBounce = (): (() => void) => {
  let prev: Sample = { y: window.scrollY, t: performance.now(), velocity: 0 };
  let touching = false;
  let lastTouchEnd = Number.NEGATIVE_INFINITY;
  let stopBounce: (() => void) | null = null;

  const onScroll = () => {
    const y = window.scrollY;
    const t = performance.now();
    const fling = !touching && isTouchFling(t, lastTouchEnd, prev.t);
    const velocity = fling ? edgeHitVelocity(prev, y, t, maxScrollY()) : 0;
    prev = { y, t, velocity: (y - prev.y) / Math.max(t - prev.t, 1) };

    if (Math.abs(velocity) < BOUNCE_MIN_SPEED) return;

    const page = document.querySelector<HTMLElement>('.columns-area--mobile');
    if (!page || !canBounce(page)) return;

    stopBounce?.();
    stopBounce = runBounce(page, velocity);
  };

  const onTouchStart = () => {
    touching = true;
    stopBounce?.();
    stopBounce = null;
  };

  const onTouchEnd = (event: TouchEvent) => {
    touching = event.touches.length > 0;
    if (!touching) lastTouchEnd = performance.now();
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onTouchEnd, { passive: true });

  return () => {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('touchcancel', onTouchEnd);
    stopBounce?.();
  };
};
