import { useEffect, useRef, useState } from 'react';

import { layoutFromWindow } from 'mastodon/is_mobile';
import { isStandaloneDisplay } from 'mastodon/utils/display_mode';
import { registerPullRefresh } from 'mastodon/utils/pull_to_refresh';

export const usePullRefresh = (
  refresh: () => Promise<unknown>,
  enabled = true,
) => {
  const [standalone] = useState(isStandaloneDisplay);
  const [mobile] = useState(() => layoutFromWindow() === 'mobile');
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const active = enabled && standalone && mobile;

  useEffect(() => {
    if (!active) return undefined;

    return registerPullRefresh(() => refreshRef.current());
  }, [active]);
};
