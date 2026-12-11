import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

import { prefersReducedMotion } from 'mastodon/features/ui/util/tab_slide';
import { mountKeyboardDebug } from 'mastodon/utils/keyboard_debug';
import {
  KEYBOARD_DOWN_EASE,
  KEYBOARD_DOWN_MS,
  KEYBOARD_UP_EASE,
  KEYBOARD_UP_MS,
} from 'mastodon/utils/keyboard_motion';

const KEYBOARD_MIN_HEIGHT = 100;

export interface ViewportBox {
  top: number;
  height: number;
}

export const keyboardViewportBox = (
  layoutHeight: number,
  viewport: { height: number; offsetTop: number; scale: number; width?: number },
  layoutWidth?: number,
): ViewportBox | null => {
  if (viewport.scale > 1.01) return null;
  if (layoutWidth !== undefined && viewport.width !== undefined && layoutWidth - viewport.width > 1)
    return null;
  if (layoutHeight - viewport.height <= KEYBOARD_MIN_HEIGHT) return null;
  return {
    top: Math.max(0, Math.round(viewport.offsetTop)),
    height: Math.round(viewport.height),
  };
};

const motionFor = (opening: boolean) =>
  opening
    ? `${KEYBOARD_UP_MS}ms ${KEYBOARD_UP_EASE}`
    : `${KEYBOARD_DOWN_MS}ms ${KEYBOARD_DOWN_EASE}`;

const setBox = (el: HTMLElement, box: ViewportBox) => {
  el.style.setProperty('--lw-vv-top', `${box.top}px`);
  el.style.setProperty('--lw-vv-height', `${box.height}px`);
};

const ROOM_PROPS = ['--lw-room-left', '--lw-room-width'];

const clearBox = (el: HTMLElement) => {
  el.style.removeProperty('--lw-vv-top');
  el.style.removeProperty('--lw-vv-height');
  ROOM_PROPS.forEach((name) => {
    el.style.removeProperty(name);
  });
  el.style.transition = '';
};

export const useKeyboardViewport = (ref: RefObject<HTMLElement>): boolean => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el) return undefined;

    let open = false;
    let written: ViewportBox | null = null;
    let baseHeight = 0;
    let naturalTop = 0;
    let closing: ReturnType<typeof setTimeout> | null = null;
    let lastResizeAt = Number.NEGATIVE_INFINITY;
    let curve = motionFor(true);

    const write = (box: ViewportBox, transition: string) => {
      el.style.transition = transition;
      setBox(el, box);
      written = box;
    };

    const stopClosing = () => {
      if (closing !== null) clearTimeout(closing);
      closing = null;
    };

    const finishClose = () => {
      closing = null;
      written = null;
      clearBox(el);
      setOpen(false);
    };

    const startOpen = () => {
      const rect = el.getBoundingClientRect();
      naturalTop = Math.round(rect.top);
      baseHeight = rect.height;
      if (getComputedStyle(el).position !== 'fixed') {
        el.style.setProperty('--lw-room-left', `${Math.round(rect.left)}px`);
        el.style.setProperty('--lw-room-width', `${Math.round(rect.width)}px`);
      }
      write({ top: naturalTop, height: baseHeight }, 'none');
      setOpen(true);
      void el.offsetHeight;
    };

    const apply = () => {
      const box = keyboardViewportBox(window.innerHeight, vv, window.innerWidth);
      const reduced = prefersReducedMotion();

      if (box) {
        stopClosing();
        if (!open && !written) startOpen();
        open = true;
        const next = box;
        if (written && written.top === next.top && written.height === next.height) return;

        const now = performance.now();
        if (!written || written.height !== next.height) {
          curve = motionFor(next.height < (written?.height ?? baseHeight));
          lastResizeAt = now;
        }
        const animate = !reduced && now - lastResizeAt < KEYBOARD_DOWN_MS;
        write(next, animate ? `transform ${curve}, height ${curve}` : 'none');
        return;
      }

      if (!open) return;
      open = false;
      if (reduced) {
        finishClose();
        return;
      }
      const down = motionFor(false);
      write({ top: naturalTop, height: baseHeight }, `transform ${down}, height ${down}`);
      closing = setTimeout(finishClose, KEYBOARD_DOWN_MS);
    };

    const unmountDebug = mountKeyboardDebug();
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    window.addEventListener('resize', apply);

    return () => {
      unmountDebug();
      stopClosing();
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
      window.removeEventListener('resize', apply);
      clearBox(el);
    };
  }, [ref]);

  return open;
};
