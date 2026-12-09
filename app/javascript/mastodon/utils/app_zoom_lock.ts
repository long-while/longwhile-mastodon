import { isStandaloneDisplay } from './display_mode';

export const ZOOM_LOCKED_CLASS = 'lw-zoom-locked';

const LOCKED_VIEWPORT_PARTS = ['maximum-scale=1', 'user-scalable=no'];

export const lockedViewportContent = (content: string): string => {
  const parts = content
    .split(',')
    .map((part) => part.trim())
    .filter(
      (part) =>
        part.length > 0 &&
        !/^(maximum-scale|user-scalable)\s*=/i.test(part),
    );

  return [...parts, ...LOCKED_VIEWPORT_PARTS].join(', ');
};

const preventGesture = (event: Event) => {
  event.preventDefault();
};

export const installAppZoomLock = (): (() => void) | null => {
  if (!isStandaloneDisplay()) return null;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const original = meta?.content ?? null;

  if (meta) meta.content = lockedViewportContent(meta.content);
  document.documentElement.classList.add(ZOOM_LOCKED_CLASS);
  document.addEventListener('gesturestart', preventGesture);
  document.addEventListener('gesturechange', preventGesture);

  return () => {
    if (meta && original !== null) meta.content = original;
    document.documentElement.classList.remove(ZOOM_LOCKED_CLASS);
    document.removeEventListener('gesturestart', preventGesture);
    document.removeEventListener('gesturechange', preventGesture);
  };
};
