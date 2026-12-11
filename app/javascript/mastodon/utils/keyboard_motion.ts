export const KEYBOARD_UP_MS = 390;
export const KEYBOARD_UP_EASE = 'cubic-bezier(0.25, 0.9, 0.2, 1)';
export const KEYBOARD_DOWN_MS = 430;
export const KEYBOARD_DOWN_EASE = 'cubic-bezier(0.25, 1, 0.3, 1)';

export interface KeyboardFrame {
  height: number;
  gap: number;
}

export type KeyboardStep =
  | { kind: 'grow'; from: number }
  | { kind: 'shrink'; from: number; to: number }
  | { kind: 'none' };

export const planKeyboardStep = (
  committed: KeyboardFrame,
  offset: number,
  next: KeyboardFrame,
): KeyboardStep => {
  const currentY = committed.height - committed.gap + offset;
  const targetY = next.height - next.gap;

  if (next.height >= committed.height) {
    if (next.height === committed.height && next.gap === committed.gap && offset === 0)
      return { kind: 'none' };
    return { kind: 'grow', from: currentY - targetY };
  }

  return {
    kind: 'shrink',
    from: offset,
    to: targetY - (committed.height - committed.gap),
  };
};
