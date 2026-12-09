import { defineMessages } from 'react-intl';
import type { MessageDescriptor } from 'react-intl';

import type {
  FollowCleanupFilter,
  FollowCleanupOperation,
} from 'mastodon/api_types/follow_cleanup';

export const messages = defineMessages({
  title: { id: 'follow_cleanup.title', defaultMessage: 'Clean up follows' },
  tabsLabel: {
    id: 'follow_cleanup.tabs_label',
    defaultMessage: 'Follow lists',
  },
  searchLabel: {
    id: 'follow_cleanup.search.label',
    defaultMessage: 'Search accounts',
  },
  searchPlaceholder: {
    id: 'follow_cleanup.search.placeholder',
    defaultMessage: 'Search by name or @username',
  },
  searchClear: {
    id: 'follow_cleanup.search.clear',
    defaultMessage: 'Clear search',
  },
  toolbar: {
    id: 'follow_cleanup.toolbar',
    defaultMessage: 'Actions for selected accounts',
  },
  failed: {
    id: 'follow_cleanup.done.failed',
    defaultMessage:
      '{count, plural, one {# account} other {# accounts}} could not be processed. Please try again.',
  },
  nothing: {
    id: 'follow_cleanup.done.nothing',
    defaultMessage: 'There was nothing to change.',
  },
});

export const tabMessages: Record<FollowCleanupFilter, MessageDescriptor> =
  defineMessages({
    mutual: { id: 'follow_cleanup.tab.mutual', defaultMessage: 'Mutual' },
    followers_only: {
      id: 'follow_cleanup.tab.followers_only',
      defaultMessage: 'Followers only',
    },
    following_only: {
      id: 'follow_cleanup.tab.following_only',
      defaultMessage: 'Following only',
    },
  });

export const hintMessages: Record<FollowCleanupFilter, MessageDescriptor> =
  defineMessages({
    mutual: {
      id: 'follow_cleanup.hint.mutual',
      defaultMessage: 'You and these accounts follow each other.',
    },
    followers_only: {
      id: 'follow_cleanup.hint.followers_only',
      defaultMessage: "These accounts follow you, but you don't follow them.",
    },
    following_only: {
      id: 'follow_cleanup.hint.following_only',
      defaultMessage: "You follow these accounts, but they don't follow you.",
    },
  });

export const emptyMessages: Record<FollowCleanupFilter, MessageDescriptor> =
  defineMessages({
    mutual: {
      id: 'follow_cleanup.empty.mutual',
      defaultMessage: 'There are no accounts you follow each other with.',
    },
    followers_only: {
      id: 'follow_cleanup.empty.followers_only',
      defaultMessage: 'Everyone who follows you is followed back.',
    },
    following_only: {
      id: 'follow_cleanup.empty.following_only',
      defaultMessage: 'Everyone you follow follows you back.',
    },
  });

export const actionMessages: Record<FollowCleanupOperation, MessageDescriptor> =
  defineMessages({
    unfollow: {
      id: 'follow_cleanup.action.unfollow',
      defaultMessage: 'Unfollow',
    },
    remove_follower: {
      id: 'follow_cleanup.action.remove_follower',
      defaultMessage: 'Remove from followers',
    },
    sever: { id: 'follow_cleanup.action.sever', defaultMessage: 'Sever' },
  });

export const confirmTitleMessages: Record<
  FollowCleanupOperation,
  MessageDescriptor
> = defineMessages({
  unfollow: {
    id: 'follow_cleanup.confirm.unfollow.title',
    defaultMessage:
      'Unfollow {count, plural, one {# account} other {# accounts}}?',
  },
  remove_follower: {
    id: 'follow_cleanup.confirm.remove_follower.title',
    defaultMessage:
      'Remove {count, plural, one {# follower} other {# followers}}?',
  },
  sever: {
    id: 'follow_cleanup.confirm.sever.title',
    defaultMessage:
      'Sever with {count, plural, one {# account} other {# accounts}}?',
  },
});

export const confirmMessages: Record<
  FollowCleanupOperation,
  MessageDescriptor
> = defineMessages({
  unfollow: {
    id: 'follow_cleanup.confirm.unfollow.message',
    defaultMessage:
      "Their posts will no longer appear in your home timeline. They won't be notified.",
  },
  remove_follower: {
    id: 'follow_cleanup.confirm.remove_follower.message',
    defaultMessage:
      "They will stop following you and won't see your followers-only posts. They won't be notified.",
  },
  sever: {
    id: 'follow_cleanup.confirm.sever.message',
    defaultMessage:
      'You will unfollow them and remove them from your followers. This is the same as blocking and then unblocking them, and no block is recorded.',
  },
});

export const doneMessages: Record<FollowCleanupOperation, MessageDescriptor> =
  defineMessages({
    unfollow: {
      id: 'follow_cleanup.done.unfollow',
      defaultMessage:
        'Unfollowed {count, plural, one {# account} other {# accounts}}.',
    },
    remove_follower: {
      id: 'follow_cleanup.done.remove_follower',
      defaultMessage:
        'Removed {count, plural, one {# follower} other {# followers}}.',
    },
    sever: {
      id: 'follow_cleanup.done.sever',
      defaultMessage:
        'Severed with {count, plural, one {# account} other {# accounts}}.',
    },
  });
