import type { PropsWithChildren } from 'react';
import { useCallback, useMemo, useRef } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import AtIcon from '@/images/tabler/at.svg?react';
import BellIcon from '@/images/tabler/bell.svg?react';
import AlternateEmailIcon from '@/material-icons/400-24px/alternate_email.svg?react';
import HomeIcon from '@/material-icons/400-24px/home-fill.svg?react';
import InsertChartIcon from '@/material-icons/400-24px/insert_chart.svg?react';
import PersonAddIcon from '@/material-icons/400-24px/person_add.svg?react';
import RepeatIcon from '@/material-icons/400-24px/repeat.svg?react';
import StarIcon from '@/material-icons/400-24px/star.svg?react';
import { setNotificationsFilter } from 'mastodon/actions/notification_groups';
import { Icon } from 'mastodon/components/icon';
import { SwipeTabs } from 'mastodon/components/swipe_tabs';
import { useHideOnScroll } from 'mastodon/hooks/useHideOnScroll';
import { useSwipeDrawerScreen } from 'mastodon/hooks/useSwipeDrawerScreen';
import {
  selectSettingsNotificationsQuickFilterActive,
  selectSettingsNotificationsQuickFilterAdvanced,
} from 'mastodon/selectors/settings';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

const tooltips = defineMessages({
  mentions: { id: 'notifications.filter.mentions', defaultMessage: 'Mentions' },
  favourites: {
    id: 'notifications.filter.favourites',
    defaultMessage: 'Favorites',
  },
  boosts: { id: 'notifications.filter.boosts', defaultMessage: 'Boosts' },
  polls: { id: 'notifications.filter.polls', defaultMessage: 'Poll results' },
  follows: { id: 'notifications.filter.follows', defaultMessage: 'Follows' },
  statuses: {
    id: 'notifications.filter.statuses',
    defaultMessage: 'Updates from people you follow',
  },
  label: { id: 'notifications.filter.label', defaultMessage: 'Notification filter' },
});

const BASIC_TABS = [
  {
    key: 'all',
    icon: BellIcon,
    label: <FormattedMessage id='notifications.filter.all' defaultMessage='All' />,
  },
  {
    key: 'noti_mention',
    icon: AtIcon,
    label: (
      <FormattedMessage
        id='notifications.filter.noti_mention'
        defaultMessage='Mentions'
      />
    ),
  },
] as const;

const BasicFilterBar: React.FC<{ selectedFilter: string }> = ({
  selectedFilter,
}) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const tabs = useMemo(() => [...BASIC_TABS], []);
  const handleSelect = useCallback(
    (index: number) => {
      const tab = BASIC_TABS[index];
      if (tab) void dispatch(setNotificationsFilter({ filterType: tab.key }));
    },
    [dispatch],
  );

  return (
    <SwipeTabs
      className='lw-tabs--bar notification__tabs'
      tabs={tabs}
      active={Math.max(
        0,
        BASIC_TABS.findIndex(({ key }) => key === selectedFilter),
      )}
      onSelect={handleSelect}
      label={intl.formatMessage(tooltips.label)}
      swipeable
    />
  );
};

const BarButton: React.FC<
  PropsWithChildren<{
    selectedFilter: string;
    type: string;
    title?: string;
  }>
> = ({ selectedFilter, type, title, children }) => {
  const dispatch = useAppDispatch();

  const onClick = useCallback(() => {
    void dispatch(setNotificationsFilter({ filterType: type }));
  }, [dispatch, type]);

  return (
    <button
      className={selectedFilter === type ? 'active' : ''}
      onClick={onClick}
      title={title}
    >
      {children}
    </button>
  );
};

export const FilterBar: React.FC = () => {
  const ref = useRef<HTMLDivElement>(null);

  useHideOnScroll(ref, true);

  return (
    <div ref={ref} className='notification__tabs-wrapper'>
      <FilterBarContent />
    </div>
  );
};

const FilterBarContent: React.FC = () => {
  const intl = useIntl();

  const selectedFilter = useAppSelector(
    selectSettingsNotificationsQuickFilterActive,
  );
  const advancedMode = useAppSelector(
    selectSettingsNotificationsQuickFilterAdvanced,
  );

  useSwipeDrawerScreen(advancedMode);

  if (advancedMode)
    return (
      <div className='notification__filter-bar'>
        <BarButton selectedFilter={selectedFilter} type='all' key='all'>
          <FormattedMessage
            id='notifications.filter.all'
            defaultMessage='All'
          />
        </BarButton>
        <BarButton
          selectedFilter={selectedFilter}
          type='mention'
          key='mention'
          title={intl.formatMessage(tooltips.mentions)}
        >
          <Icon id='reply-all' icon={AlternateEmailIcon} />
        </BarButton>
        <BarButton
          selectedFilter={selectedFilter}
          type='favourite'
          key='favourite'
          title={intl.formatMessage(tooltips.favourites)}
        >
          <Icon id='star' icon={StarIcon} />
        </BarButton>
        <BarButton
          selectedFilter={selectedFilter}
          type='reblog'
          key='reblog'
          title={intl.formatMessage(tooltips.boosts)}
        >
          <Icon id='retweet' icon={RepeatIcon} />
        </BarButton>
        <BarButton
          selectedFilter={selectedFilter}
          type='poll'
          key='poll'
          title={intl.formatMessage(tooltips.polls)}
        >
          <Icon id='tasks' icon={InsertChartIcon} />
        </BarButton>
        <BarButton
          selectedFilter={selectedFilter}
          type='status'
          key='status'
          title={intl.formatMessage(tooltips.statuses)}
        >
          <Icon id='home' icon={HomeIcon} />
        </BarButton>
        <BarButton
          selectedFilter={selectedFilter}
          type='follow'
          key='follow'
          title={intl.formatMessage(tooltips.follows)}
        >
          <Icon id='user-plus' icon={PersonAddIcon} />
        </BarButton>
      </div>
    );
  return <BasicFilterBar selectedFilter={selectedFilter} />;
};
