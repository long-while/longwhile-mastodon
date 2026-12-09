import { DRAWER_WIDTH } from 'mastodon/utils/swipe_navigation';

import {
  DRAWER_ACTIVE_CLASS,
  DRAWER_DRAGGING_CLASS,
  DRAWER_SPRING_OMEGA,
  currentDrawerProgress,
  dragDrawer,
  enableDrawerPush,
  holdDrawer,
  isDrawerAnimating,
  settleDrawer,
  springAt,
} from '../drawer_motion';

const root = document.documentElement;
const FRAME_MS = 16;

let main: HTMLElement;
let bar: HTMLElement;
let fab: HTMLElement;
let edge: HTMLElement;
let wrapper: HTMLElement;
let content: HTMLElement;

const el = (className: string, tag = 'div') => {
  const node = document.createElement(tag);
  node.className = className;
  document.body.appendChild(node);

  return node;
};

const shiftOf = (node: HTMLElement) => {
  const match = /translate3d\((-?[\d.]+)px/.exec(node.style.transform);

  return match ? Number(match[1]) : null;
};

const run = (ms: number) => {
  vi.advanceTimersByTime(ms);
};

const sample = (frames: number): number[] => {
  const xs: number[] = [];

  for (let i = 0; i < frames; i += 1) {
    run(FRAME_MS);
    xs.push(shiftOf(main) ?? Number.NaN);
  }

  return xs;
};

const atFrame = (open: boolean, velocity: number, from: number, frame: number) => {
  settleDrawer(false);
  run(2000);
  dragDrawer(from);
  settleDrawer(open, velocity);
  const xs = sample(frame);

  return xs[xs.length - 1] ?? Number.NaN;
};

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'],
  });
  main = el('columns-area__panels__main');
  bar = el('ui__navigation-bar');
  fab = el('ui__compose-fab');
  edge = el('navigation-panel__card-edge');
  wrapper = el('navigation-panel__wrapper');
  content = document.createElement('div');
  content.className = 'navigation-panel';
  wrapper.appendChild(content);
  enableDrawerPush(true);
});

afterEach(() => {
  enableDrawerPush(false);
  document.body.classList.remove('reduce-motion', 'lw-bar-moved');
  document.body.style.cssText = '';
  [main, bar, fab, edge, wrapper].forEach((node) => {
    node.remove();
  });
  vi.useRealTimers();
});

describe('springAt', () => {
  it('starts at the offset and converges to the target without crossing it', () => {
    const start = springAt(-1, 0, DRAWER_SPRING_OMEGA, 0);
    expect(start.offset).toBe(-1);

    let previous = -1;
    for (let t = 0.01; t < 1.5; t += 0.01) {
      const { offset } = springAt(-1, 0, DRAWER_SPRING_OMEGA, t);
      expect(offset).toBeLessThanOrEqual(0);
      expect(offset).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = offset;
    }

    expect(Math.abs(springAt(-1, 0, DRAWER_SPRING_OMEGA, 0.4).offset)).toBeLessThan(0.01);
  });

  it('keeps the seeded velocity at t = 0', () => {
    expect(springAt(-0.5, 3, DRAWER_SPRING_OMEGA, 0).velocity).toBeCloseTo(3);
  });
});

describe('drawer motion', () => {
  it('follows the finger 1:1 while dragging, with no animation frame pending', () => {
    dragDrawer(0.4);

    expect(root.classList.contains(DRAWER_ACTIVE_CLASS)).toBe(true);
    expect(root.classList.contains(DRAWER_DRAGGING_CLASS)).toBe(true);
    expect(shiftOf(main)).toBe(0.4 * DRAWER_WIDTH);
    expect(shiftOf(bar)).toBe(0.4 * DRAWER_WIDTH);
    expect(shiftOf(fab)).toBe(0.4 * DRAWER_WIDTH);
    expect(shiftOf(edge)).toBe(0.4 * DRAWER_WIDTH);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('writes no custom property on <html> while moving', () => {
    dragDrawer(0.3);
    settleDrawer(true);
    sample(5);

    expect(root.style.getPropertyValue('--lw-drawer-p')).toBe('');
  });

  it('fades the drawer content in and grows the corners with progress', () => {
    dragDrawer(0.2);
    const early = Number(content.style.opacity);
    dragDrawer(0.8);

    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(1);
    expect(content.style.opacity).toBe('1');
    expect(edge.style.getPropertyValue('--lw-corner')).toBe('1');
  });

  it('opens with a spring that arrives, stops and leaves no frame running', () => {
    settleDrawer(true);
    expect(isDrawerAnimating()).toBe(true);

    const xs = sample(16);
    expect(xs[xs.length - 1]).toBeGreaterThan(0.9 * DRAWER_WIDTH);

    run(2000);
    expect(shiftOf(main)).toBe(DRAWER_WIDTH);
    expect(currentDrawerProgress()).toBe(1);
    expect(isDrawerAnimating()).toBe(false);
    expect(root.classList.contains(DRAWER_ACTIVE_CLASS)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('never overshoots, even when thrown hard', () => {
    dragDrawer(0.2);
    settleDrawer(true, 6000);
    const xs = sample(40);

    expect(Math.max(...xs)).toBeLessThanOrEqual(DRAWER_WIDTH);
    xs.slice(1).forEach((x, i) => {
      expect(x).toBeGreaterThanOrEqual((xs[i] ?? 0) - 1e-6);
    });
  });

  it('is seeded by the release velocity: a fling gets there sooner than a slow release', () => {
    const slow = atFrame(true, 0, 0.3, 4);
    const fling = atFrame(true, 3000, 0.3, 4);

    expect(fling).toBeGreaterThan(slow);
  });

  it('ignores a release velocity that points away from the target', () => {
    dragDrawer(0.5);
    settleDrawer(true, -4000);
    const xs = sample(6);

    xs.slice(1).forEach((x, i) => {
      expect(x).toBeGreaterThanOrEqual((xs[i] ?? 0) - 1e-6);
    });
    expect(xs[0]).toBeGreaterThanOrEqual(0.5 * DRAWER_WIDTH - 1e-6);
  });

  it('keeps the release velocity when the same target is requested again', () => {
    const once = atFrame(true, 3000, 0.3, 3);

    settleDrawer(false);
    run(2000);
    dragDrawer(0.3);
    settleDrawer(true, 3000);
    settleDrawer(true);
    const twice = sample(3).pop();

    expect(twice).toBeCloseTo(once, 6);
  });

  it('closes with the spring, then drops every inline style and class', () => {
    settleDrawer(true);
    run(2000);
    settleDrawer(false);
    expect(root.classList.contains(DRAWER_ACTIVE_CLASS)).toBe(true);

    run(2000);
    expect(root.classList.contains(DRAWER_ACTIVE_CLASS)).toBe(false);
    expect(root.classList.contains(DRAWER_DRAGGING_CLASS)).toBe(false);
    [main, bar, fab, edge].forEach((node) => {
      expect(node.style.transform).toBe('');
    });
    expect(edge.style.opacity).toBe('');
    expect(content.style.opacity).toBe('');
    expect(root.style.getPropertyValue('--lw-card-bg')).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops where it is when held, and carries on from there', () => {
    settleDrawer(true);
    sample(4);
    const held = holdDrawer();

    expect(held.open).toBe(true);
    expect(held.progress).toBeGreaterThan(0);
    expect(held.progress).toBeLessThan(1);
    expect(isDrawerAnimating()).toBe(false);

    const frozen = shiftOf(main);
    run(500);
    expect(shiftOf(main)).toBe(frozen);

    dragDrawer(held.progress + 0.1);
    expect(shiftOf(main)).toBeCloseTo((held.progress + 0.1) * DRAWER_WIDTH, 1);

    settleDrawer(false);
    const first = sample(1)[0] ?? Number.NaN;
    expect(first).toBeCloseTo((held.progress + 0.1) * DRAWER_WIDTH, 0);
  });

  it('resumes toward the original target after a hold with no drag', () => {
    settleDrawer(true);
    sample(3);
    const { open } = holdDrawer();
    settleDrawer(open);
    run(2000);

    expect(shiftOf(main)).toBe(DRAWER_WIDTH);
  });

  it('reverses smoothly when closed while still opening', () => {
    settleDrawer(true);
    const opening = sample(5);
    settleDrawer(false);
    const closing = sample(30);

    expect(closing[0]).toBeGreaterThanOrEqual(0);
    expect(Math.abs((closing[0] ?? 0) - (opening[opening.length - 1] ?? 0))).toBeLessThan(
      0.2 * DRAWER_WIDTH,
    );
    run(2000);
    expect(root.classList.contains(DRAWER_ACTIVE_CLASS)).toBe(false);
  });

  it('still slides under reduce-motion', () => {
    document.body.classList.add('reduce-motion');

    settleDrawer(true);
    expect(shiftOf(main)).toBeLessThan(DRAWER_WIDTH);
    run(2000);
    expect(shiftOf(main)).toBe(DRAWER_WIDTH);
  });

  it('keeps the bottom bar where scrolling put it while moving it sideways', () => {
    document.body.classList.add('lw-bar-moved');
    document.body.style.setProperty('--lw-bar-offset', '60px');

    dragDrawer(0.5);

    expect(bar.style.transform).toBe('translate3d(142.5px, 60px, 0)');
    expect(fab.style.transform).toBe('translate3d(142.5px, 60px, 0)');
    expect(main.style.transform).toBe('translate3d(142.5px, 0px, 0)');
  });

  it('reads an opaque drawer colour even when the theme paints a translucent one', () => {
    document.body.style.backgroundColor = 'rgb(0, 0, 0)';
    wrapper.style.backgroundColor = 'rgba(255, 255, 255, 0.5)';

    dragDrawer(0.1);

    expect(root.style.getPropertyValue('--lw-drawer-bg')).toBe('rgb(128, 128, 128)');
  });

  it('does nothing in the browser (overlay drawer)', () => {
    enableDrawerPush(false);
    settleDrawer(true);
    expect(root.classList.contains(DRAWER_ACTIVE_CLASS)).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('leaves no classes behind when dragged without push mode', () => {
    enableDrawerPush(false);
    dragDrawer(0.5);
    settleDrawer(false);
    expect(root.classList.contains(DRAWER_ACTIVE_CLASS)).toBe(false);
    expect(root.classList.contains(DRAWER_DRAGGING_CLASS)).toBe(false);
    expect(main.style.transform).toBe('');
  });

  it('cancels a pending close when reopened', () => {
    settleDrawer(true);
    run(2000);
    settleDrawer(false);
    run(FRAME_MS * 2);
    settleDrawer(true);
    run(2000);

    expect(root.classList.contains(DRAWER_ACTIVE_CLASS)).toBe(true);
    expect(shiftOf(main)).toBe(DRAWER_WIDTH);
  });
});
