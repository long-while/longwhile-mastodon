import { useSyncExternalStore } from 'react';

import { layoutFromWindow } from 'mastodon/is_mobile';

const subscribe = (onChange: () => void) => {
  window.addEventListener('resize', onChange);
  window.addEventListener('orientationchange', onChange);

  return () => {
    window.removeEventListener('resize', onChange);
    window.removeEventListener('orientationchange', onChange);
  };
};

const getSnapshot = () => layoutFromWindow() === 'mobile';

export const useMobileLayout = (): boolean =>
  useSyncExternalStore(subscribe, getSnapshot, () => false);
