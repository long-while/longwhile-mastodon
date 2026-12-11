import { useEffect } from 'react';

import { useAppHistory } from 'mastodon/components/router';

import { installPageTransitions } from '../util/page_transition';

export const PageTransitions: React.FC = () => {
  const history = useAppHistory();

  useEffect(() => installPageTransitions(history), [history]);

  return null;
};
