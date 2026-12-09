import { useCallback, useMemo } from 'react';

import { useIntl } from 'react-intl';

import type {
  FollowCleanupCounts,
  FollowCleanupFilter,
} from 'mastodon/api_types/follow_cleanup';
import { SwipeTabs } from 'mastodon/components/swipe_tabs';

import { FOLLOW_CLEANUP_FILTERS } from '../logic';
import { messages, tabMessages } from '../messages';

export const FollowCleanupTabs: React.FC<{
  filter: FollowCleanupFilter;
  counts: FollowCleanupCounts;
  onSelect: (filter: FollowCleanupFilter) => void;
  busy?: boolean;
}> = ({ filter, counts, onSelect, busy = false }) => {
  const intl = useIntl();

  const tabs = useMemo(
    () =>
      FOLLOW_CLEANUP_FILTERS.map((item) => ({
        key: item,
        label: (
          <>
            {intl.formatMessage(tabMessages[item])}
            <span className='follow-cleanup-tabs__count'>
              {intl.formatNumber(counts[item])}
            </span>
          </>
        ),
      })),
    [intl, counts],
  );

  const handleSelect = useCallback(
    (index: number) => {
      if (busy) return;
      const next = FOLLOW_CLEANUP_FILTERS[index];
      if (next) onSelect(next);
    },
    [busy, onSelect],
  );

  return (
    <SwipeTabs
      className='follow-cleanup-tabs'
      tabs={tabs}
      active={Math.max(0, FOLLOW_CLEANUP_FILTERS.indexOf(filter))}
      onSelect={handleSelect}
      label={intl.formatMessage(messages.tabsLabel)}
    />
  );
};
