const STANDALONE_QUERY =
  '(display-mode: standalone), (display-mode: fullscreen)';

export const isStandaloneDisplay = (): boolean => {
  if (typeof window === 'undefined') return false;

  const nav = window.navigator as Navigator & { standalone?: boolean };

  if (nav.standalone === true) return true;

  return typeof window.matchMedia === 'function'
    ? window.matchMedia(STANDALONE_QUERY).matches
    : false;
};
