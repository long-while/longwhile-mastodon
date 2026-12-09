import { useCallback, useEffect, useState } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import type { List as ImmutableList, Map as ImmutableMap } from 'immutable';

import { loadPending } from 'mastodon/actions/timelines';
import { Avatar } from 'mastodon/components/avatar';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

const messages = defineMessages({
  label: {
    id: 'new_posts_pill.label',
    defaultMessage:
      '{count, plural, one {# new post} other {# new posts}}, scroll to top',
  },
  text: {
    id: 'new_posts_pill.text',
    defaultMessage: '{count, plural, one {# new post} other {# new posts}}',
  },
});

const MAX_AVATARS = 3;

type Timeline = ImmutableMap<string, unknown> | undefined;

const idsOf = (timeline: Timeline, key: 'items' | 'pendingItems') =>
  (timeline?.get(key) as ImmutableList<string | null> | undefined)?.filter(
    (id): id is string => typeof id === 'string',
  );

export const pendingNewPosts = (
  timeline: Timeline,
): { count: number; statusIds: string[] } => {
  const pending = idsOf(timeline, 'pendingItems');

  if (pending && pending.size > 0) {
    return { count: pending.size, statusIds: pending.toArray() };
  }

  const unread = (timeline?.get('unread') as number | undefined) ?? 0;
  if (unread <= 0) return { count: 0, statusIds: [] };

  return {
    count: unread,
    statusIds: idsOf(timeline, 'items')?.take(unread).toArray() ?? [],
  };
};

export const showsNewPostsPill = (timeline: Timeline): boolean =>
  timeline?.get('top') === false && pendingNewPosts(timeline).count > 0;

const useNewestAuthors = (statusIds: string[]) =>
  useAppSelector((state) => {
    const ids: string[] = [];

    for (const statusId of statusIds) {
      const accountId = state.statuses.getIn([statusId, 'account']) as
        | string
        | undefined;

      if (accountId && !ids.includes(accountId)) ids.push(accountId);
      if (ids.length >= MAX_AVATARS) break;
    }

    return ids.join(',');
  });

const PillAvatar: React.FC<{ accountId: string }> = ({ accountId }) => {
  const account = useAppSelector((state) => state.accounts.get(accountId));

  return <Avatar account={account} size={20} />;
};

interface Props {
  timelineId: string;
  onScrollToTop: () => void;
}

export const NewPostsPill: React.FC<Props> = ({
  timelineId,
  onScrollToTop,
}) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const timeline = useAppSelector(
    (state) =>
      (state.timelines as ImmutableMap<string, unknown>).get(
        timelineId,
      ) as Timeline,
  );
  const [dismissed, setDismissed] = useState(false);
  const atTop = timeline?.get('top') !== false;
  const { count, statusIds } = pendingNewPosts(timeline);
  const authorIds = useNewestAuthors(statusIds);
  const hasPending = !!idsOf(timeline, 'pendingItems')?.size;

  useEffect(() => {
    if (atTop) setDismissed(false);
  }, [atTop]);

  const handleClick = useCallback(() => {
    setDismissed(true);
    if (hasPending) dispatch(loadPending(timelineId));
    onScrollToTop();
  }, [dispatch, hasPending, onScrollToTop, timelineId]);

  if (dismissed || !showsNewPostsPill(timeline)) return null;

  return (
    <button
      type='button'
      className='new-posts-pill'
      onClick={handleClick}
      aria-label={intl.formatMessage(messages.label, { count })}
    >
      {authorIds && (
        <span className='new-posts-pill__avatars' aria-hidden='true'>
          {authorIds.split(',').map((accountId) => (
            <PillAvatar key={accountId} accountId={accountId} />
          ))}
        </span>
      )}
      <span aria-hidden='true'>
        {intl.formatMessage(messages.text, { count })}
      </span>
    </button>
  );
};
