import { useCallback, useEffect, useRef, useState } from 'react';

const OWN_ACTION_SELECTOR =
  'a, button, video, audio, input, textarea, .dm-message__menu, .media-gallery';

const FLOATING_SELECTOR =
  '.dropdown-menu, .modal-root, .actions-modal, .lw-modal';

const isTouchLike = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(hover: none), (pointer: coarse)').matches;

export const useTapReveal = () => {
  const [active, setActive] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!active) return undefined;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target;

      if (!(target instanceof Element)) return;
      if (rootRef.current?.contains(target)) return;
      if (target.closest(FLOATING_SELECTOR)) return;

      setActive(false);
    };

    document.addEventListener('pointerdown', handlePointerDown, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
    };
  }, [active]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!isTouchLike()) return;
    if (e.target instanceof Element && e.target.closest(OWN_ACTION_SELECTOR))
      return;
    if (window.getSelection()?.toString()) return;

    setActive((value) => !value);
  }, []);

  return { active, rootRef, handleClick };
};
