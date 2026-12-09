import { DRAWER_WIDTH } from 'mastodon/utils/swipe_navigation';

export const DRAWER_PUSH_CLASS = 'lw-drawer-push';
export const DRAWER_ACTIVE_CLASS = 'lw-drawer-active';
export const DRAWER_DRAGGING_CLASS = 'lw-drawer-dragging';

export const DRAWER_SPRING_OMEGA = 20;
const REST_DISTANCE_PX = 0.25;
const REST_SPEED_PX_PER_S = 8;
const MAX_SETTLE_S = 1.5;
const MAX_RELEASE_SPEED = 10;
const CORNER_FULL_AT = 0.4;
const CONTENT_FULL_AT = 0.65;
const BAR_MOVED_CLASS = 'lw-bar-moved';

type Mode = 'idle' | 'drag' | 'spring' | 'held';

interface Targets {
  main: HTMLElement | null;
  bar: HTMLElement | null;
  fab: HTMLElement | null;
  edge: HTMLElement | null;
  content: HTMLElement | null;
}

interface State {
  mode: Mode;
  progress: number;
  target: boolean;
  frame: number | undefined;
  from: number;
  velocity: number;
  lastVelocity: number;
  startedAt: number | null;
}

const state: State = {
  mode: 'idle',
  progress: 0,
  target: false,
  frame: undefined,
  from: 0,
  velocity: 0,
  lastVelocity: 0,
  startedAt: null,
};

let targets: Targets | null = null;

const root = () => document.documentElement;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const round2 = (value: number) => Math.round(value * 100) / 100;

const clampSpeed = (value: number) =>
  Math.min(MAX_RELEASE_SPEED, Math.max(-MAX_RELEASE_SPEED, value));

export const springAt = (
  offset0: number,
  velocity0: number,
  omega: number,
  t: number,
): { offset: number; velocity: number } => {
  const decay = Math.exp(-omega * t);
  const c2 = velocity0 + omega * offset0;
  const linear = offset0 + c2 * t;

  return {
    offset: linear * decay,
    velocity: (c2 - omega * linear) * decay,
  };
};

interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const COLOR_PATTERN =
  /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/;

const parseColor = (value: string): Rgba | null => {
  const match = COLOR_PATTERN.exec(value.trim());
  if (!match) return null;

  const alpha = match[4] === undefined ? 1 : Number(match[4]);

  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
    a: match[5] ? alpha / 100 : alpha,
  };
};

const mix = (top: Rgba, below: Rgba): Rgba => ({
  r: top.r * top.a + below.r * (1 - top.a),
  g: top.g * top.a + below.g * (1 - top.a),
  b: top.b * top.a + below.b * (1 - top.a),
  a: 1,
});

const opaqueBackground = (element: Element | null): string | null => {
  const layers: Rgba[] = [];

  for (let node = element; node; node = node.parentElement) {
    const raw = window.getComputedStyle(node).backgroundColor;
    const color = parseColor(raw);

    if (!color && raw && raw !== 'transparent') {
      if (layers.length === 0) return raw;
      break;
    }
    if (!color || color.a === 0) continue;

    layers.push(color);
    if (color.a >= 1) break;
  }

  const bottom = layers.pop();
  if (!bottom) return null;

  const result = layers
    .reverse()
    .reduce((below, layer) => mix(layer, below), mix(bottom, { r: 255, g: 255, b: 255, a: 1 }));

  return `rgb(${Math.round(result.r)}, ${Math.round(result.g)}, ${Math.round(result.b)})`;
};

const captureColors = () => {
  const drawer = opaqueBackground(
    document.querySelector('.navigation-panel__wrapper'),
  );
  const card = opaqueBackground(
    document.querySelector('.columns-area__panels__main'),
  );

  if (drawer) root().style.setProperty('--lw-drawer-bg', drawer);
  if (card) root().style.setProperty('--lw-card-bg', card);
};

const find = (selector: string) =>
  document.querySelector<HTMLElement>(selector);

const findTargets = (): Targets => ({
  main: find('.columns-area__panels__main'),
  bar: find('.ui__navigation-bar'),
  fab: find('.ui__compose-fab'),
  edge: find('.navigation-panel__card-edge'),
  content: find('.navigation-panel__wrapper > .navigation-panel'),
});

const targetsStale = (current: Targets) =>
  !current.main?.isConnected || (current.edge && !current.edge.isConnected);

const currentTargets = (): Targets => {
  if (!targets || targetsStale(targets)) targets = findTargets();

  return targets;
};

const barOffsetY = () => {
  const { body } = document;
  if (!body.classList.contains(BAR_MOVED_CLASS)) return 0;

  return parseFloat(body.style.getPropertyValue('--lw-bar-offset')) || 0;
};

const shift = (element: HTMLElement | null, x: number, y = 0) => {
  if (element) {
    element.style.transform = `translate3d(${round2(x)}px, ${round2(y)}px, 0)`;
  }
};

const render = (progress: number) => {
  state.progress = progress;

  const { main, bar, fab, edge, content } = currentTargets();
  const x = progress * DRAWER_WIDTH;
  const y = barOffsetY();

  shift(main, x);
  shift(bar, x, y);
  shift(fab, x, y);

  if (edge) {
    shift(edge, x);
    edge.style.opacity = String(round2(Math.min(1, progress * 20)));
    edge.style.setProperty(
      '--lw-corner',
      String(round2(Math.min(1, progress / CORNER_FULL_AT))),
    );
  }
  if (content) {
    content.style.opacity = String(round2(Math.min(1, progress / CONTENT_FULL_AT)));
  }
};

const clearStyles = (current: Targets) => {
  [current.main, current.bar, current.fab, current.edge].forEach((el) => {
    el?.style.removeProperty('transform');
  });
  current.edge?.style.removeProperty('opacity');
  current.edge?.style.removeProperty('--lw-corner');
  current.content?.style.removeProperty('opacity');
};

const isActive = () => root().classList.contains(DRAWER_ACTIVE_CLASS);

const cancelFrame = () => {
  if (state.frame !== undefined) cancelAnimationFrame(state.frame);
  state.frame = undefined;
};

const activate = () => {
  if (isActive()) return;

  captureColors();
  targets = findTargets();
  state.progress = 0;
  root().classList.add(DRAWER_ACTIVE_CLASS);
  render(0);
};

const deactivate = () => {
  cancelFrame();
  clearStyles(targets ?? findTargets());
  targets = null;
  state.mode = 'idle';
  state.progress = 0;
  state.target = false;
  state.lastVelocity = 0;
  root().classList.remove(DRAWER_ACTIVE_CLASS, DRAWER_DRAGGING_CLASS);
  root().style.removeProperty('--lw-drawer-bg');
  root().style.removeProperty('--lw-card-bg');
};

const finish = () => {
  if (state.target) {
    render(1);
    state.mode = 'idle';
    state.lastVelocity = 0;
    return;
  }

  deactivate();
};

const step = (now: number) => {
  state.frame = undefined;
  if (state.mode !== 'spring') return;

  state.startedAt ??= now;

  const t = (now - state.startedAt) / 1000;
  const goal = state.target ? 1 : 0;
  const { offset, velocity } = springAt(
    state.from - goal,
    state.velocity,
    DRAWER_SPRING_OMEGA,
    t,
  );
  const settled =
    Math.abs(offset) * DRAWER_WIDTH < REST_DISTANCE_PX &&
    Math.abs(velocity) * DRAWER_WIDTH < REST_SPEED_PX_PER_S;

  if (settled || t >= MAX_SETTLE_S) {
    render(goal);
    finish();
    return;
  }

  state.lastVelocity = velocity;
  render(clamp01(goal + offset));
  state.frame = requestAnimationFrame(step);
};

export const isDrawerPushEnabled = () =>
  root().classList.contains(DRAWER_PUSH_CLASS);

export const enableDrawerPush = (enabled: boolean) => {
  root().classList.toggle(DRAWER_PUSH_CLASS, enabled);

  if (!enabled) deactivate();
};

export const isDrawerAnimating = () => state.mode === 'spring';

export const currentDrawerProgress = () => state.progress;

export const dragDrawer = (progress: number) => {
  if (!isDrawerPushEnabled()) return;

  cancelFrame();
  activate();
  root().classList.add(DRAWER_DRAGGING_CLASS);
  state.mode = 'drag';
  state.target = progress >= 0.5;
  render(clamp01(progress));
};

export const holdDrawer = (): { progress: number; open: boolean } => {
  cancelFrame();
  if (state.mode === 'spring') state.mode = 'held';

  return { progress: state.progress, open: state.target };
};

export const settleDrawer = (open: boolean, velocityPxPerSec = 0) => {
  if (!isDrawerPushEnabled()) return;
  if (state.mode === 'spring' && state.target === open) return;
  if (!open && !isActive()) return;
  if (open && state.mode === 'idle' && isActive() && state.progress >= 1) return;

  activate();
  cancelFrame();
  root().classList.remove(DRAWER_DRAGGING_CLASS);
  state.target = open;

  const carry = state.mode === 'spring' && velocityPxPerSec === 0;
  const released = clampSpeed(velocityPxPerSec / DRAWER_WIDTH);

  state.velocity = carry
    ? state.lastVelocity
    : open
      ? Math.max(0, released)
      : Math.min(0, released);
  state.from = state.progress;
  state.startedAt = null;
  state.mode = 'spring';
  state.frame = requestAnimationFrame(step);
};
