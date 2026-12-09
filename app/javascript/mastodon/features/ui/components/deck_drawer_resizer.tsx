import { useCallback, useEffect, useRef, useState } from 'react';

import { defineMessages, useIntl } from 'react-intl';

const messages = defineMessages({
  label: {
    id: 'deck.drawer_resizer.label',
    defaultMessage: 'Resize the compose panel',
  },
});

export const DRAWER_WIDTH_STORAGE_KEY = 'longwhile.deck.drawerWidth';
export const DRAWER_WIDTH_DEFAULT = 460;
export const DRAWER_WIDTH_MIN = 320;
export const DRAWER_WIDTH_MAX = 720;
const KEYBOARD_STEP = 20;
const CSS_VARIABLE = '--deck-drawer-width';

export const clampDrawerWidth = (width: number) => {
  if (!Number.isFinite(width)) return DRAWER_WIDTH_DEFAULT;

  return Math.round(
    Math.min(DRAWER_WIDTH_MAX, Math.max(DRAWER_WIDTH_MIN, width)),
  );
};

export const readStoredDrawerWidth = () => {
  try {
    const raw = window.localStorage.getItem(DRAWER_WIDTH_STORAGE_KEY);

    return raw === null ? DRAWER_WIDTH_DEFAULT : clampDrawerWidth(Number(raw));
  } catch {
    return DRAWER_WIDTH_DEFAULT;
  }
};

const storeDrawerWidth = (width: number) => {
  try {
    window.localStorage.setItem(DRAWER_WIDTH_STORAGE_KEY, String(width));
  } catch {}
};

const applyDrawerWidth = (width: number) => {
  document.body.style.setProperty(CSS_VARIABLE, `${width}px`);
};

export const DeckDrawerResizer: React.FC = () => {
  const intl = useIntl();
  const [width, setWidth] = useState(readStoredDrawerWidth);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const widthRef = useRef(width);

  useEffect(() => {
    widthRef.current = width;
    applyDrawerWidth(width);
  }, [width]);

  useEffect(
    () => () => {
      document.body.style.removeProperty(CSS_VARIABLE);
    },
    [],
  );

  const commit = useCallback((next: number) => {
    const clamped = clampDrawerWidth(next);
    setWidth(clamped);
    storeDrawerWidth(clamped);
  }, []);

  const handlePointerMove = useCallback((event: PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;

    const rtl = document.body.classList.contains('rtl');
    const delta = (event.clientX - drag.startX) * (rtl ? -1 : 1);
    setWidth(clampDrawerWidth(drag.startWidth + delta));
  }, []);

  const handlePointerUp = useCallback(() => {
    dragRef.current = null;
    document.body.classList.remove('deck-drawer-resizing');
    window.removeEventListener('pointermove', handlePointerMove);
    storeDrawerWidth(widthRef.current);
  }, [handlePointerMove]);

  useEffect(
    () => () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      document.body.classList.remove('deck-drawer-resizing');
    },
    [handlePointerMove, handlePointerUp],
  );

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;

      event.preventDefault();
      dragRef.current = { startX: event.clientX, startWidth: width };
      document.body.classList.add('deck-drawer-resizing');
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp, { once: true });
    },
    [width, handlePointerMove, handlePointerUp],
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      const rtl = document.body.classList.contains('rtl');
      const grow = rtl ? 'ArrowLeft' : 'ArrowRight';
      const shrink = rtl ? 'ArrowRight' : 'ArrowLeft';

      if (event.key === grow) {
        event.preventDefault();
        commit(width + KEYBOARD_STEP);
      } else if (event.key === shrink) {
        event.preventDefault();
        commit(width - KEYBOARD_STEP);
      } else if (event.key === 'Home') {
        event.preventDefault();
        commit(DRAWER_WIDTH_MIN);
      } else if (event.key === 'End') {
        event.preventDefault();
        commit(DRAWER_WIDTH_MAX);
      }
    },
    [commit, width],
  );

  const handleDoubleClick = useCallback(() => {
    commit(DRAWER_WIDTH_DEFAULT);
  }, [commit]);

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      className='deck-drawer-resizer'
      role='separator'
      aria-orientation='vertical'
      aria-label={intl.formatMessage(messages.label)}
      aria-valuemin={DRAWER_WIDTH_MIN}
      aria-valuemax={DRAWER_WIDTH_MAX}
      aria-valuenow={width}
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onKeyDown={handleKeyDown}
      onDoubleClick={handleDoubleClick}
    />
  );
};
