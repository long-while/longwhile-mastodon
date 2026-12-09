import { useCallback, useMemo } from 'react';

import { FormattedMessage, defineMessages, useIntl } from 'react-intl';

import HashIcon from '@/images/tabler/hash.svg?react';
import MessageIcon from '@/images/tabler/message.svg?react';
import UsersIcon from '@/images/tabler/users.svg?react';
import type { IconProp } from 'mastodon/components/icon';
import { SwipeTabs } from 'mastodon/components/swipe_tabs';

import { SEARCH_TABS } from '../search_params';
import type { SearchTab } from '../search_params';

const messages = defineMessages({
  label: { id: 'search.tabs_label', defaultMessage: 'Search results' },
});

const TAB_LABELS: Record<SearchTab, React.ReactNode> = {
  all: <FormattedMessage id='search_results.all' defaultMessage='All' />,
  accounts: (
    <FormattedMessage id='search_results.accounts' defaultMessage='Profiles' />
  ),
  statuses: (
    <FormattedMessage id='search_results.statuses' defaultMessage='Posts' />
  ),
  hashtags: (
    <FormattedMessage id='search_results.hashtags' defaultMessage='Hashtags' />
  ),
};

const TAB_ICONS: Partial<Record<SearchTab, IconProp>> = {
  accounts: UsersIcon,
  statuses: MessageIcon,
  hashtags: HashIcon,
};

export const SearchTabs: React.FC<{
  active: SearchTab;
  onChange: (tab: SearchTab) => void;
}> = ({ active, onChange }) => {
  const intl = useIntl();
  const tabs = useMemo(
    () =>
      SEARCH_TABS.map((tab) => ({
        key: tab,
        label: TAB_LABELS[tab],
        icon: TAB_ICONS[tab],
      })),
    [],
  );
  const handleSelect = useCallback(
    (index: number) => {
      const tab = SEARCH_TABS[index];
      if (tab) onChange(tab);
    },
    [onChange],
  );

  return (
    <SwipeTabs
      className='lw-tabs--bar search-page__tabs'
      tabs={tabs}
      active={Math.max(0, SEARCH_TABS.indexOf(active))}
      onSelect={handleSelect}
      label={intl.formatMessage(messages.label)}
      swipeable
      drawerOnFirst={false}
    />
  );
};
