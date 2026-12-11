
import { resetScrollChrome } from 'mastodon/hooks/useHideOnScroll';

export const PIN_TIMEOUT_MS = 4000;

const RELEASE_EVENTS = ['touchstart', 'wheel', 'keydown', 'mousedown'] as const;

export const headerBottom = (): number => {
  const header = document.querySelector(
    '.tabs-bar__wrapper .column-header__wrapper',
  );
  return Math.max(0, header?.getBoundingClientRect().bottom ?? 0);
};

export const pinDelta = (nodeTop: number, targetTop: number): number => {
  const delta = nodeTop - targetTop;
  return Math.abs(delta) < 1 ? 0 : delta;
};

export interface PinOptions {
  scroller: () => HTMLElement | null;
  node: () => HTMLElement | null;
  observe: () => HTMLElement | null;
  spacer: () => HTMLElement | null;
}

export const spacerHeight = (
  viewportBottom: number,
  targetTop: number,
  contentBelow: number,
): number => Math.max(0, Math.round(viewportBottom - targetTop - contentBelow));

export class FocusedStatusPin {
  private options: PinOptions;
  private active = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private observer: ResizeObserver | null = null;

  constructor(options: PinOptions) {
    this.options = options;
  }

  start() {
    this.stop();
    this.active = true;
    RELEASE_EVENTS.forEach((type) => {
      window.addEventListener(type, this.release, { passive: true, capture: true });
    });
    this.timer = setTimeout(this.release, PIN_TIMEOUT_MS);

    const target = this.options.observe();
    if (target && typeof ResizeObserver === 'function') {
      this.observer = new ResizeObserver(() => {
        this.apply();
      });
      this.observer.observe(target);
    }

    this.apply();
  }

  apply = () => {
    if (!this.active) return;

    const node = this.options.node();
    if (!node) return;

    const scroller = this.options.scroller();
    const targetTop = scroller
      ? scroller.getBoundingClientRect().top
      : headerBottom();

    this.fitSpacer(node, scroller, targetTop);

    if (scroller) {
      const delta = pinDelta(node.getBoundingClientRect().top, targetTop);
      if (delta) scroller.scrollTop += delta;
      return;
    }

    const delta = pinDelta(node.getBoundingClientRect().top, targetTop);
    if (!delta) return;

    window.scrollBy(0, delta);
    resetScrollChrome();
  };

  private fitSpacer(
    node: HTMLElement,
    scroller: HTMLElement | null,
    targetTop: number,
  ) {
    const spacer = this.options.spacer();
    if (!spacer) return;

    const viewportBottom = scroller
      ? scroller.getBoundingClientRect().top + scroller.clientHeight
      : window.innerHeight;
    const contentBelow =
      spacer.getBoundingClientRect().top - node.getBoundingClientRect().top;
    const height = spacerHeight(viewportBottom, targetTop, contentBelow);

    spacer.style.height = height > 0 ? `${height}px` : '';
  }

  isActive() {
    return this.active;
  }

  release = () => {
    this.stop();
  };

  stop() {
    this.active = false;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.observer?.disconnect();
    this.observer = null;
    RELEASE_EVENTS.forEach((type) => {
      window.removeEventListener(type, this.release, { capture: true });
    });
  }
}
