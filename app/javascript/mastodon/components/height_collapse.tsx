import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import classNames from 'classnames';

const UNMOUNT_FALLBACK_MS = 600;

export const HeightCollapse: React.FC<{
  open: boolean;
  children: React.ReactNode;
}> = ({ open, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(open);

  if (open && !mounted) setMounted(true);

  useLayoutEffect(() => {
    if (!open || !mounted || expanded) return;
    void ref.current?.offsetHeight;
    setExpanded(true);
  }, [open, mounted, expanded]);

  useEffect(() => {
    if (open) return undefined;

    setExpanded(false);
    const timer = setTimeout(() => {
      setMounted(false);
    }, UNMOUNT_FALLBACK_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [open]);

  useLayoutEffect(() => {
    ref.current?.toggleAttribute('inert', !open);
  }, [open, mounted]);

  const handleTransitionEnd = useCallback(
    (event: React.TransitionEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget || open) return;
      setMounted(false);
    },
    [open],
  );

  if (!mounted) return null;

  return (
    <div
      ref={ref}
      className={classNames('lw-height-collapse', {
        'lw-height-collapse--open': expanded,
      })}
      onTransitionEnd={handleTransitionEnd}
    >
      <div className='lw-height-collapse__inner'>{children}</div>
    </div>
  );
};
