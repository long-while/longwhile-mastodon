import { useCallback, useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';

export const SWIPE_REVEAL_DISTANCE = 88;
export const SWIPE_MAX_OVERSHOOT = 32;
const OVERSHOOT_RESISTANCE = 0.35;

const LOCK_THRESHOLD = 8;
const CANCEL_VERTICAL_THRESHOLD = 10;
const REVEAL_RATIO = 0.4;
const OFFSET_PROPERTY = '--lw-swipe-x';
const DRAGGING_CLASS = 'lw-account-sheet__row--dragging';
const ITEM_DRAGGING_CLASS = 'lw-account-sheet__item--dragging';

interface DragState {
  startX: number;
  startY: number;
  base: number;
  offset: number;
  locked: boolean;
}

interface SwipeRevealOptions {
  enabled: boolean;
  revealed: boolean;
  onRevealChange: (revealed: boolean) => void;
}

interface SwipeReveal {
  rowRef: RefObject<HTMLDivElement>;
  handlers: {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
  };
  wasJustDragged: () => boolean;
}

export const resolveSwipeOffset = (raw: number): number => {
  if (raw >= 0) {
    return 0;
  }

  if (raw >= -SWIPE_REVEAL_DISTANCE) {
    return raw;
  }

  const over = -SWIPE_REVEAL_DISTANCE - raw;

  return (
    -SWIPE_REVEAL_DISTANCE -
    Math.min(SWIPE_MAX_OVERSHOOT, over * OVERSHOOT_RESISTANCE)
  );
};

export const shouldStayRevealed = (offset: number): boolean =>
  offset < -SWIPE_REVEAL_DISTANCE * REVEAL_RATIO;

export const useSwipeReveal = ({
  enabled,
  revealed,
  onRevealChange,
}: SwipeRevealOptions): SwipeReveal => {
  const rowRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const draggedRef = useRef(false);
  const clearDraggedTimer = useRef<number | null>(null);

  const setOffset = useCallback((value: number) => {
    rowRef.current?.parentElement?.style.setProperty(
      OFFSET_PROPERTY,
      `${value}px`,
    );
  }, []);

  const setDragging = useCallback((dragging: boolean) => {
    rowRef.current?.classList.toggle(DRAGGING_CLASS, dragging);
    rowRef.current?.parentElement?.classList.toggle(
      ITEM_DRAGGING_CLASS,
      dragging,
    );
  }, []);

  useEffect(() => {
    setOffset(revealed ? -SWIPE_REVEAL_DISTANCE : 0);
  }, [revealed, setOffset]);

  useEffect(
    () => () => {
      if (clearDraggedTimer.current !== null) {
        window.clearTimeout(clearDraggedTimer.current);
      }
    },
    [],
  );

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!enabled || (event.pointerType === 'mouse' && event.button !== 0)) {
        return;
      }

      dragRef.current = {
        startX: event.clientX,
        startY: event.clientY,
        base: revealed ? -SWIPE_REVEAL_DISTANCE : 0,
        offset: revealed ? -SWIPE_REVEAL_DISTANCE : 0,
        locked: false,
      };
    },
    [enabled, revealed],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;

      if (!drag) {
        return;
      }

      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;

      if (!drag.locked) {
        if (
          Math.abs(dy) > CANCEL_VERTICAL_THRESHOLD &&
          Math.abs(dy) > Math.abs(dx)
        ) {
          dragRef.current = null;
          return;
        }

        if (Math.abs(dx) < LOCK_THRESHOLD || Math.abs(dx) < Math.abs(dy)) {
          return;
        }

        drag.locked = true;
        setDragging(true);

        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {}
      }

      drag.offset = resolveSwipeOffset(drag.base + dx);
      setOffset(drag.offset);
    },
    [setDragging, setOffset],
  );

  const finish = useCallback(() => {
    const drag = dragRef.current;
    dragRef.current = null;

    if (!drag?.locked) {
      return;
    }

    setDragging(false);

    const nextRevealed = shouldStayRevealed(drag.offset);
    setOffset(nextRevealed ? -SWIPE_REVEAL_DISTANCE : 0);
    onRevealChange(nextRevealed);

    draggedRef.current = true;
    clearDraggedTimer.current = window.setTimeout(() => {
      draggedRef.current = false;
    }, 60);
  }, [onRevealChange, setDragging, setOffset]);

  const wasJustDragged = useCallback(() => draggedRef.current, []);

  return {
    rowRef,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finish,
      onPointerCancel: finish,
    },
    wasJustDragged,
  };
};

export const SHEET_DISMISS_DISTANCE = 96;
export const SHEET_DISMISS_VELOCITY = 0.6;
const SHEET_DRAG_LOCK = 6;
const SHEET_OFFSET_PROPERTY = '--lw-sheet-drag-y';
const SHEET_DRAGGING_CLASS = 'lw-account-sheet--dragging';
const MOBILE_QUERY = '(max-width: 759px)';

export const shouldDismissSheet = (offset: number, velocity: number): boolean =>
  offset > SHEET_DISMISS_DISTANCE || velocity > SHEET_DISMISS_VELOCITY;

interface SheetDismissHandlers {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
}

interface SheetDrag {
  startY: number;
  startTime: number;
  offset: number;
  velocity: number;
  lastY: number;
  lastTime: number;
  locked: boolean;
}

const isMobileSheet = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia(MOBILE_QUERY).matches;

export const useSheetDragDismiss = (
  sheetRef: RefObject<HTMLElement>,
  onDismiss: () => void,
): SheetDismissHandlers => {
  const dragRef = useRef<SheetDrag | null>(null);

  const setOffset = useCallback(
    (value: number) => {
      sheetRef.current?.style.setProperty(SHEET_OFFSET_PROPERTY, `${value}px`);
    },
    [sheetRef],
  );

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (
      !isMobileSheet() ||
      (event.pointerType === 'mouse' && event.button !== 0)
    ) {
      return;
    }

    const now = event.timeStamp;
    dragRef.current = {
      startY: event.clientY,
      startTime: now,
      offset: 0,
      velocity: 0,
      lastY: event.clientY,
      lastTime: now,
      locked: false,
    };
  }, []);

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const drag = dragRef.current;

      if (!drag) {
        return;
      }

      const dy = event.clientY - drag.startY;

      if (!drag.locked) {
        if (Math.abs(dy) < SHEET_DRAG_LOCK) {
          return;
        }

        drag.locked = true;
        sheetRef.current?.classList.add(SHEET_DRAGGING_CLASS);

        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {}
      }

      const elapsed = event.timeStamp - drag.lastTime;

      if (elapsed > 0) {
        drag.velocity = (event.clientY - drag.lastY) / elapsed;
      }

      drag.lastY = event.clientY;
      drag.lastTime = event.timeStamp;
      drag.offset = Math.max(0, dy);
      setOffset(drag.offset);
    },
    [setOffset, sheetRef],
  );

  const finish = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      dragRef.current = null;

      if (!drag?.locked) {
        return;
      }

      sheetRef.current?.classList.remove(SHEET_DRAGGING_CLASS);

      if (
        event.type === 'pointerup' &&
        shouldDismissSheet(drag.offset, drag.velocity)
      ) {
        onDismiss();
        return;
      }

      setOffset(0);
    },
    [onDismiss, setOffset, sheetRef],
  );

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp: finish,
    onPointerCancel: finish,
  };
};
