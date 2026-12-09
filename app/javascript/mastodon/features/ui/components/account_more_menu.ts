import { useMemo } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import { openModal } from 'mastodon/actions/modal';
import { MENU_ICONS } from 'mastodon/components/menu_icons';
import { useAppDispatch } from 'mastodon/store';

export const accountMoreMenuMessages = defineMessages({
  edit_profile: { id: 'account.edit_profile', defaultMessage: 'Edit profile' },
  follow_requests: {
    id: 'navigation_bar.follow_requests',
    defaultMessage: 'Follow requests',
  },
  filters: { id: 'navigation_bar.filters', defaultMessage: 'Muted words' },
  mutes: { id: 'navigation_bar.mutes', defaultMessage: 'Muted users' },
  blocks: { id: 'navigation_bar.blocks', defaultMessage: 'Blocked users' },
  logout: { id: 'navigation_bar.logout', defaultMessage: 'Logout' },
});

export const useAccountMoreMenuItems = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();

  return useMemo(() => {
    const handleLogoutClick = () => {
      dispatch(openModal({ modalType: 'CONFIRM_LOG_OUT', modalProps: {} }));
    };

    const handleEditProfileClick = () => {
      dispatch(openModal({ modalType: 'PROFILE_EDIT', modalProps: {} }));
    };

    return [
      {
        text: intl.formatMessage(accountMoreMenuMessages.edit_profile),
        action: handleEditProfileClick,
        icon: MENU_ICONS.editProfile,
      },
      {
        text: intl.formatMessage(accountMoreMenuMessages.filters),
        href: '/filters',
        icon: MENU_ICONS.mutedWords,
      },
      {
        text: intl.formatMessage(accountMoreMenuMessages.mutes),
        to: '/mutes',
        icon: MENU_ICONS.mute,
      },
      {
        text: intl.formatMessage(accountMoreMenuMessages.blocks),
        to: '/blocks',
        icon: MENU_ICONS.block,
      },
      null,
      {
        text: intl.formatMessage(accountMoreMenuMessages.logout),
        action: handleLogoutClick,
        icon: MENU_ICONS.logout,
        dangerous: true,
      },
    ];
  }, [intl, dispatch]);
};
