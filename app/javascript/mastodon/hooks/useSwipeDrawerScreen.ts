import { useEffect, useState } from 'react';

import { useMobileLayout } from 'mastodon/hooks/useMobileLayout';
import { isStandaloneDisplay } from 'mastodon/utils/display_mode';
import { registerSwipeScreen } from 'mastodon/utils/swipe_navigation';

export const useSwipeDrawerScreen = (enabled = true) => {
  const [standalone] = useState(isStandaloneDisplay);
  const mobile = useMobileLayout();
  const active = enabled && standalone && mobile;

  useEffect(() => {
    if (!active) return undefined;

    return registerSwipeScreen({ count: 1, active: 0, drawerOnFirst: true });
  }, [active]);
};
