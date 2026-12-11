import { useCallback, useEffect } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import classNames from 'classnames';

import MegaphoneFillIcon from '@/styles/bird-theme-svg/megaphone-fill.svg?react';
import MegaphoneIcon from '@/styles/bird-theme-svg/megaphone.svg?react';
import { fetchAnnouncements, toggleShowAnnouncements } from 'mastodon/actions/announcements';
import { HeightCollapse } from 'mastodon/components/height_collapse';
import { IconWithBadge } from 'mastodon/components/icon_with_badge';
import AnnouncementsContainer from 'mastodon/features/getting_started/containers/announcements_container';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

const messages = defineMessages({
  show_announcements: { id: 'home.show_announcements', defaultMessage: 'Show announcements' },
  hide_announcements: { id: 'home.hide_announcements', defaultMessage: 'Hide announcements' },
});

const FETCH_DELAY_MS = 700;

export const useFetchAnnouncementsOnMount = (signedIn) => {
  const dispatch = useAppDispatch();

  useEffect(() => {
    if (!signedIn) return undefined;

    const timer = setTimeout(() => dispatch(fetchAnnouncements()), FETCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [dispatch, signedIn]);
};

export const AnnouncementsButton = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const items = useAppSelector((state) => state.getIn(['announcements', 'items']));
  const show = useAppSelector((state) => state.getIn(['announcements', 'show']));

  const handleClick = useCallback((e) => {
    e.stopPropagation();
    dispatch(toggleShowAnnouncements());
  }, [dispatch]);

  if (items.isEmpty()) return null;

  const label = intl.formatMessage(show ? messages.hide_announcements : messages.show_announcements);
  const unread = items.count((item) => !item.get('read'));

  return (
    <button
      type='button'
      className={classNames('column-header__button', 'column-header__button--announcements', { 'active': show })}
      title={label}
      aria-label={label}
      aria-pressed={show}
      onClick={handleClick}
    >
      <IconWithBadge id='megaphone' icon={show ? MegaphoneFillIcon : MegaphoneIcon} count={unread} />
    </button>
  );
};

export const AnnouncementsPanel = () => {
  const hasAnnouncements = useAppSelector((state) => !state.getIn(['announcements', 'items']).isEmpty());
  const show = useAppSelector((state) => state.getIn(['announcements', 'show']));

  return (
    <HeightCollapse open={hasAnnouncements && show}>
      <AnnouncementsContainer />
    </HeightCollapse>
  );
};
