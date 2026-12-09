export const EDGE_GUARD_PX = 20;
const TAP_SLOP_PX = 10;
const TAP_MAX_MS = 500;

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

export const startsAtLeftEdge = (event: TouchEvent): boolean => {
  if (event.touches.length !== 1) return false;

  const touch = event.touches[0];
  if (!touch || touch.clientX > EDGE_GUARD_PX) return false;

  const target = event.target;
  return !(target instanceof Element && target.closest(EDITABLE_SELECTOR));
};

interface PendingTap {
  x: number;
  y: number;
  time: number;
  target: EventTarget | null;
}

export const installEdgeBackGuard = (): (() => void) => {
  let pending: PendingTap | null = null;

  const onStart = (event: TouchEvent) => {
    if (!startsAtLeftEdge(event)) {
      pending = null;
      return;
    }

    event.preventDefault();
    const touch = event.touches[0];
    pending = touch
      ? {
          x: touch.clientX,
          y: touch.clientY,
          time: event.timeStamp,
          target: event.target,
        }
      : null;
  };

  const onMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!pending || !touch) return;

    const moved = Math.hypot(touch.clientX - pending.x, touch.clientY - pending.y);
    if (moved > TAP_SLOP_PX) pending = null;
  };

  const onEnd = (event: TouchEvent) => {
    const tap = pending;
    pending = null;

    if (!tap || event.timeStamp - tap.time > TAP_MAX_MS) return;
    if (tap.target instanceof Element) {
      tap.target.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          clientX: tap.x,
          clientY: tap.y,
          detail: 1,
        }),
      );
    }
  };

  const onCancel = () => {
    pending = null;
  };

  document.addEventListener('touchstart', onStart, { passive: false });
  document.addEventListener('touchmove', onMove, { passive: true });
  document.addEventListener('touchend', onEnd);
  document.addEventListener('touchcancel', onCancel);

  return () => {
    document.removeEventListener('touchstart', onStart);
    document.removeEventListener('touchmove', onMove);
    document.removeEventListener('touchend', onEnd);
    document.removeEventListener('touchcancel', onCancel);
  };
};
