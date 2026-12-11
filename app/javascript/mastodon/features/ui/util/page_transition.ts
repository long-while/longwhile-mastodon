import type { History, Location } from 'history';

import { takeAppBack } from 'mastodon/utils/app_back';
import { isBottomBarRoot } from 'mastodon/utils/bottom_bar_routes';
import { KEYBOARD_UP_EASE, KEYBOARD_UP_MS } from 'mastodon/utils/keyboard_motion';

import { DRAWER_ACTIVE_CLASS } from './drawer_motion';
import { prefersReducedMotion } from './tab_slide';

export const PARALLAX = 0.3;
export const SCRIM_MAX = 0.12;
const PUSH_MS = 320;
const BACK_MS = 260;
const SNAPSHOT_LIMIT = 5;
const OFFSCREEN_MARGIN = 200;
const EDGE_OVERLAP = 1;
const NAVIGATION_TIMEOUT_MS = 800;
const MOBILE_QUERY = '(max-width: 759px)';
const MAIN_SELECTOR = '.columns-area__panels__main:not(.lw-page-layer__content)';

export const BACK_BUTTON_SELECTOR = [
  '.column-header__back-button',
  '.column-back-button',
  '.dm-room-header__back',
  '.search-page__back',
].join(', ');
const HISTORY_BACK_SELECTOR = '.column-header__back-button, .column-back-button';

export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

export const layerOffsets = (progress: number, width: number) => ({
  top: Math.min(width - EDGE_OVERLAP, progress * width),
  under: -PARALLAX * width * (1 - progress),
  scrim: SCRIM_MAX * (1 - progress),
});

type Action = 'PUSH' | 'POP' | 'REPLACE';

export const COMPOSE_PATH = '/publish';
export const COMPOSE_SHEET_IN_MS = KEYBOARD_UP_MS;
export const COMPOSE_SHEET_IN_EASE = KEYBOARD_UP_EASE;
export const COMPOSE_SHEET_OUT_MS = 250;
const COMPOSE_SHEET_OUT_EASE = 'cubic-bezier(0.5, 0.7, 0.3, 0.65)';

export const shouldSlideIn = (from: string, to: string): boolean =>
  from !== to && !isBottomBarRoot(to) && to !== COMPOSE_PATH && from !== COMPOSE_PATH;

const stack: string[] = [];
const snapshots = new Map<string, HTMLElement>();

const keyOf = <S>(location: Location<S>) => location.key ?? 'initial';

export const updateStack = (keys: string[], action: Action, key: string) => {
  if (action === 'PUSH') keys.push(key);
  else if (action === 'REPLACE') keys[Math.max(0, keys.length - 1)] = key;
  else {
    const index = keys.lastIndexOf(key);
    if (index === -1) keys.push(key);
    else keys.length = index + 1;
  }
};

const rememberSnapshot = (key: string, layer: HTMLElement) => {
  snapshots.delete(key);
  snapshots.set(key, layer);
  while (snapshots.size > SNAPSHOT_LIMIT) {
    const oldest = snapshots.keys().next().value;
    if (oldest === undefined) break;
    snapshots.delete(oldest);
  }
};

const pruneSnapshots = () => {
  snapshots.forEach((_, key) => {
    if (!stack.slice(0, -1).includes(key)) snapshots.delete(key);
  });
};

const isOffscreen = (el: Element) => {
  if (el.getClientRects().length === 0) return true;
  const rect = el.getBoundingClientRect();
  return rect.bottom < -OFFSCREEN_MARGIN || rect.top > window.innerHeight + OFFSCREEN_MARGIN;
};

const pruneOffscreen = (original: HTMLElement, clone: HTMLElement) => {
  const selector = '[role="feed"] > *, .scrollable > div > *';
  const originals = Array.from(original.querySelectorAll(selector));
  const copies = Array.from(clone.querySelectorAll(selector));
  if (originals.length !== copies.length) return;

  originals.forEach((el, i) => {
    const copy = copies[i];
    if (!copy || !isOffscreen(el)) return;
    const spacer = document.createElement('div');
    spacer.style.height = `${el.getBoundingClientRect().height}px`;
    copy.replaceWith(spacer);
  });
};

const copyCanvases = (original: HTMLElement, clone: HTMLElement) => {
  const sources = original.querySelectorAll('canvas');
  clone.querySelectorAll('canvas').forEach((canvas, i) => {
    const source = sources[i];
    if (!source?.width || !source.height) return;
    try {
      canvas.getContext('2d')?.drawImage(source, 0, 0);
    } catch {
    }
  });
};

const silence = (clone: HTMLElement) => {
  clone.querySelectorAll('video, audio').forEach((media) => {
    const el = media as HTMLMediaElement;
    el.removeAttribute('autoplay');
    el.preload = 'none';
    el.pause();
  });
  clone.removeAttribute('id');
  clone.querySelectorAll('[id]').forEach((el) => {
    el.removeAttribute('id');
  });
  clone.querySelectorAll('[autofocus]').forEach((el) => {
    el.removeAttribute('autofocus');
  });
};

const pinHeader = (main: HTMLElement, clone: HTMLElement) => {
  const header = main.querySelector('.tabs-bar__wrapper');
  const copy = clone.querySelector<HTMLElement>('.tabs-bar__wrapper');
  if (!header || !copy) return;

  const want = header.getBoundingClientRect().top;
  copy.style.setProperty('transform', 'none', 'important');
  copy.style.setProperty('position', 'relative', 'important');
  const have = copy.getBoundingClientRect().top;
  copy.style.setProperty('top', `${want - have}px`, 'important');
};

export const captureSnapshot = (main: HTMLElement): HTMLElement => {
  const rect = main.getBoundingClientRect();
  const layer = document.createElement('div');
  layer.className = 'lw-page-layer lw-page-layer--snapshot';
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;

  const clone = main.cloneNode(true) as HTMLElement;
  pruneOffscreen(main, clone);
  copyCanvases(main, clone);
  silence(clone);
  clone.classList.remove('lw-page-moving', 'lw-page-moving--under');
  clone.style.transform = '';
  clone.classList.add('lw-page-layer__content');
  clone.style.position = 'absolute';
  clone.style.margin = '0';
  clone.style.top = `${rect.top}px`;
  clone.style.left = `${rect.left}px`;
  clone.style.width = `${rect.width}px`;
  layer.appendChild(clone);

  layer.style.visibility = 'hidden';
  main.parentElement?.appendChild(layer);
  pinHeader(main, clone);
  layer.remove();
  layer.style.visibility = '';

  return layer;
};

const blankLayer = () => {
  const layer = document.createElement('div');
  layer.className = 'lw-page-layer';
  layer.setAttribute('aria-hidden', 'true');
  return layer;
};

interface Scene {
  main: HTMLElement;
  top: HTMLElement;
  under: HTMLElement;
  scrim: HTMLElement;
  layer: HTMLElement;
  frame: number | undefined;
}

let scene: Scene | null = null;

const findMain = () => document.querySelector<HTMLElement>(MAIN_SELECTOR);

const openScene = (main: HTMLElement, layer: HTMLElement, layerOnTop: boolean): Scene => {
  finishScene();
  const parent = main.parentElement ?? document.body;
  const scrim = document.createElement('div');
  scrim.className = 'lw-page-scrim';
  scrim.setAttribute('aria-hidden', 'true');

  main.classList.add('lw-page-moving');
  main.classList.toggle('lw-page-moving--under', layerOnTop);
  layer.classList.toggle('lw-page-layer--top', layerOnTop);
  parent.insertBefore(scrim, main.nextSibling);
  parent.insertBefore(layer, scrim.nextSibling);

  scene = {
    main,
    top: layerOnTop ? layer : main,
    under: layerOnTop ? main : layer,
    scrim,
    layer,
    frame: undefined,
  };
  return scene;
};

const paint = (s: Scene, progress: number) => {
  const width = s.main.parentElement?.clientWidth ?? window.innerWidth;
  const offsets = layerOffsets(progress, width);
  s.top.style.transform = `translate3d(${offsets.top}px, 0, 0)`;
  s.under.style.transform = `translate3d(${offsets.under}px, 0, 0)`;
  s.scrim.style.opacity = String(offsets.scrim);
};

function finishScene() {
  const s = scene;
  scene = null;
  if (!s) return;
  if (s.frame !== undefined) cancelAnimationFrame(s.frame);
  s.main.classList.remove('lw-page-moving', 'lw-page-moving--under');
  s.main.style.transform = '';
  s.layer.style.transform = '';
  s.layer.classList.remove('lw-page-layer--top');
  s.layer.remove();
  s.scrim.remove();
}

const animate = (s: Scene, from: number, to: number, ms: number, done: () => void) => {
  const started = performance.now();
  const step = (now: number) => {
    if (scene !== s) return;
    const t = Math.min(1, (now - started) / ms);
    paint(s, from + (to - from) * easeOutCubic(t));
    if (t < 1) s.frame = requestAnimationFrame(step);
    else done();
  };
  s.frame = requestAnimationFrame(step);
};

const afterRender = (run: () => void) => {
  requestAnimationFrame(() => requestAnimationFrame(run));
};

const canAnimate = () =>
  window.matchMedia(MOBILE_QUERY).matches &&
  !document.documentElement.classList.contains(DRAWER_ACTIVE_CLASS);

const slideIn = (main: HTMLElement, under: HTMLElement) => {
  const s = openScene(main, under, false);
  paint(s, 1);
  afterRender(() => {
    animate(s, 1, 0, PUSH_MS, finishScene);
  });
};

const slideOut = (main: HTMLElement) => {
  const s = openScene(main, captureSnapshot(main), true);
  paint(s, 0);
  afterRender(() => {
    animate(s, 0, 1, BACK_MS, finishScene);
  });
};

let composeUnderlay: HTMLElement | null = null;
let pendingComposeUnderlay: HTMLElement | null = null;

const dropComposeUnderlay = () => {
  composeUnderlay?.remove();
  composeUnderlay = null;
  pendingComposeUnderlay = null;
};

const holdComposeUnderlay = (main: HTMLElement) => {
  dropComposeUnderlay();
  const layer = captureSnapshot(main);
  layer.classList.add('lw-page-layer--compose-underlay');
  pendingComposeUnderlay = layer;
};

export const attachComposeUnderlay = (host: HTMLElement | null) => {
  const layer = pendingComposeUnderlay ?? composeUnderlay;
  if (!layer || !host || layer.parentElement === host) return;
  pendingComposeUnderlay = null;
  host.appendChild(layer);
  composeUnderlay = layer;
};

const copyFieldValues = (original: HTMLElement, clone: HTMLElement) => {
  const sources = original.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>('textarea, input');
  clone.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>('textarea, input').forEach((field, i) => {
    const source = sources[i];
    if (source) field.value = source.value;
  });
};

const slideComposeDown = (main: HTMLElement) => {
  const page = main.querySelector<HTMLElement>('.lw-compose-page');
  if (!page || typeof page.animate !== 'function') return;

  const layer = blankLayer();
  layer.classList.add('lw-page-layer--sheet');
  layer.inert = true;
  const clone = page.cloneNode(true) as HTMLElement;
  copyFieldValues(page, clone);
  silence(clone);
  layer.appendChild(clone);
  document.body.appendChild(layer);

  const sheet = clone.querySelector<HTMLElement>('.lw-compose-page__sheet') ?? clone;
  const scrim = clone.querySelector<HTMLElement>('.lw-compose-page__scrim');
  const bar = clone.querySelector<HTMLElement>('.lw-compose-page__accessory');
  const timing: KeyframeAnimationOptions = {
    duration: COMPOSE_SHEET_OUT_MS,
    easing: COMPOSE_SHEET_OUT_EASE,
    fill: 'forwards',
  };
  const bottom = Math.max(window.innerHeight, document.documentElement.clientHeight);
  const distance = Math.max(bottom - sheet.getBoundingClientRect().top, sheet.offsetHeight);
  const motion = sheet.animate(
    [{ transform: 'translate3d(0, 0, 0)' }, { transform: `translate3d(0, ${distance}px, 0)` }],
    timing,
  );
  scrim?.animate([{ opacity: 1 }, { opacity: 0 }], timing);
  bar?.animate(
    [{ translate: '0 0' }, { translate: `0 ${distance}px` }],
    timing,
  );
  const remove = () => {
    layer.remove();
  };
  motion.addEventListener('finish', remove);
  motion.addEventListener('cancel', remove);
};

let swipeLanding: ReturnType<typeof setTimeout> | null = null;

const landSwipe = () => {
  if (swipeLanding === null) return;
  clearTimeout(swipeLanding);
  swipeLanding = null;
  afterRender(finishScene);
};

export const isStateOnlyReplace = (action: Action, from: string, to: string) =>
  action === 'REPLACE' && from === to;

const handleChange = <S>(location: Location<S>, action: Action, from: string) => {
  const to = location.pathname;
  if (isStateOnlyReplace(action, from, to) && swipeLanding === null) return;

  const appBack = takeAppBack();
  const main = findMain();

  if (appBack === 'swipe' || swipeLanding !== null) {
    landSwipe();
    if (to !== COMPOSE_PATH) dropComposeUnderlay();
    return;
  }
  if (!main || !canAnimate()) {
    finishScene();
    if (to !== COMPOSE_PATH) dropComposeUnderlay();
    return;
  }

  const reduced = prefersReducedMotion();
  if (from === COMPOSE_PATH && to !== COMPOSE_PATH) {
    finishScene();
    dropComposeUnderlay();
    if (appBack === 'button' && !reduced) slideComposeDown(main);
    return;
  }
  if (action === 'PUSH' && to === COMPOSE_PATH && from !== COMPOSE_PATH) {
    finishScene();
    holdComposeUnderlay(main);
    return;
  }
  if (appBack === 'button') {
    if (reduced || !shouldSlideIn(to, from)) finishScene();
    else slideOut(main);
    return;
  }
  if (action !== 'PUSH' || !shouldSlideIn(from, to)) {
    finishScene();
    return;
  }

  const under = captureSnapshot(main);
  rememberSnapshot(stack[stack.length - 2] ?? 'initial', under);
  if (reduced) finishScene();
  else slideIn(main, under);
};

export const installPageTransitions = <S>(history: History<S>) => {
  stack.length = 0;
  stack.push(keyOf(history.location));
  let from = history.location.pathname;

  return history.listen((location, action) => {
    const key = keyOf(location);
    updateStack(stack, action, key);
    const previous = from;
    from = location.pathname;
    handleChange(location, action, previous);
    if (action === 'POP') {
      snapshots.delete(key);
      pruneSnapshots();
    }
  });
};

export const findBackButton = (): HTMLElement | null => {
  const main = findMain();
  if (!main) return null;
  const buttons = main.querySelectorAll<HTMLElement>(BACK_BUTTON_SELECTOR);
  return Array.from(buttons).find((el) => el.getClientRects().length > 0) ?? null;
};

export interface BackDrag {
  move: (progress: number) => void;
  release: (commit: boolean) => void;
}

const underlayFor = (button: HTMLElement) => {
  const history = button.matches(HISTORY_BACK_SELECTOR);
  const key = stack[stack.length - 2];
  const snapshot = history && key !== undefined ? snapshots.get(key) : undefined;
  return snapshot ?? blankLayer();
};

export const beginBackDrag = (button: HTMLElement, onCommit: () => void): BackDrag | null => {
  const main = findMain();
  if (!main) return null;

  const s = openScene(main, underlayFor(button), false);
  let progress = 0;
  paint(s, 0);

  return {
    move(next) {
      if (scene !== s) return;
      progress = Math.max(0, Math.min(1, next));
      paint(s, progress);
    },
    release(commit) {
      if (scene !== s) return;
      const target = commit ? 1 : 0;
      const ms = Math.max(120, BACK_MS * Math.abs(target - progress));
      animate(s, progress, target, ms, () => {
        if (!commit) {
          finishScene();
          return;
        }
        swipeLanding = setTimeout(() => {
          swipeLanding = null;
          finishScene();
        }, NAVIGATION_TIMEOUT_MS);
        onCommit();
      });
    },
  };
};
