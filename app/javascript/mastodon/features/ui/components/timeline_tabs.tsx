import { useCallback, useMemo, useRef } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import { useHistory, useLocation } from 'react-router-dom';

import HomeIcon from '@/images/tabler/home.svg?react';
import WorldIcon from '@/images/tabler/world.svg?react';
import {
  expandHomeTimeline,
  expandPublicTimeline,
  loadPending,
} from 'mastodon/actions/timelines';
import { SwipeTabs } from 'mastodon/components/swipe_tabs';
import { useHideOnScroll } from 'mastodon/hooks/useHideOnScroll';
import { usePullRefresh } from 'mastodon/hooks/usePullRefresh';
import { useAppDispatch, useAppSelector } from 'mastodon/store';
import { peekSourceFor } from 'mastodon/utils/tab_panes';

const messages = defineMessages({
  label: { id: 'timeline_tabs.label', defaultMessage: 'Timelines' },
  home: { id: 'column.home', defaultMessage: 'Home' },
  public: { id: 'timeline_tabs.public', defaultMessage: 'Public' },
});

const TABS = [
  {
    key: 'home',
    to: '/home',
    paths: ['/home', '/timelines/home'],
    message: messages.home,
    icon: HomeIcon,
  },
  {
    key: 'public',
    to: '/public',
    paths: ['/public'],
    message: messages.public,
    icon: WorldIcon,
  },
] as const;

export const timelinePaneId = (key: string): string => `timeline:${key}`;

export const TIMELINE_TAB_PATHS: string[] = TABS.flatMap(({ paths }) => paths);

interface Props {
  onActiveClick?: () => void;
}

export const TimelineTabs: React.FC<Props> = ({ onActiveClick }) => {
  const intl = useIntl();
  const history = useHistory();
  const { pathname } = useLocation();
  const ref = useRef<HTMLSpanElement>(null);

  useHideOnScroll(ref, true);

  const dispatch = useAppDispatch();
  const onlyMedia = useAppSelector(
    (state) =>
      // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call
      state.settings.getIn(['firehose', 'onlyMedia'], false) as boolean,
  );
  const onPublic = pathname === '/public';
  usePullRefresh(async () => {
    if (onPublic) {
      await dispatch(expandPublicTimeline({ onlyMedia, toPending: true }));
      return () => dispatch(loadPending(onlyMedia ? 'public:media' : 'public'));
    }
    await dispatch(expandHomeTimeline({ toPending: true }));
    return () => dispatch(loadPending('home'));
  });

  const tabs = useMemo(
    () =>
      TABS.map(({ key, message, icon }) => ({
        key,
        icon,
        label: intl.formatMessage(message),
      })),
    [intl],
  );
  const active = Math.max(
    0,
    TABS.findIndex(({ paths }) => (paths as readonly string[]).includes(pathname)),
  );

  const peekFor = useCallback((index: number) => {
    const tab = TABS[index];

    return tab ? peekSourceFor(timelinePaneId(tab.key)) : null;
  }, []);

  const handleSelect = useCallback(
    (index: number) => {
      const tab = TABS[index];
      if (tab) history.replace(tab.to);
    },
    [history],
  );

  return (
    <span ref={ref} className='column-header__tabs'>
      <SwipeTabs
        as='span'
        tabs={tabs}
        active={active}
        onSelect={handleSelect}
        onActiveClick={onActiveClick}
        label={intl.formatMessage(messages.label)}
        swipeable
        rememberKey='timeline'
        peekFor={peekFor}
      />
    </span>
  );
};
