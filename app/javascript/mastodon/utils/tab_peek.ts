export interface PeekBox {
  top: number;
  height: number;
}

export const peekBox = (
  pageTop: number,
  clipTop: number,
  viewportHeight: number,
): PeekBox => ({
  top: clipTop - pageTop,
  height: Math.max(0, viewportHeight - clipTop),
});

interface ShiftInput {
  scrollDelta: number | null;
  contentTopAtScrollZero: number;
  clipTop: number;
}

export const peekShift = ({
  scrollDelta,
  contentTopAtScrollZero,
  clipTop,
}: ShiftInput): number =>
  scrollDelta !== null ? -scrollDelta : contentTopAtScrollZero - clipTop;
