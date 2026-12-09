import { useEffect, useMemo } from 'react';

import { fetchContext } from 'mastodon/actions/statuses_typed';
import {
  getAncestorsIds,
  getDescendantsIds,
} from 'mastodon/selectors/contexts';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import type { CapturePost } from './model';
import { toCapturePosts } from './model';
import { threadOrder } from './range';

const NO_IDS: string[] = [];

export interface CaptureThread {
  loading: boolean;
  ancestorsIds: string[];
  descendantsIds: string[];
  posts: CapturePost[];
}

export const useCaptureThread = (statusId: string): CaptureThread => {
  const dispatch = useAppDispatch();
  const inReplyToId = useAppSelector(
    (state) =>
      (state.statuses.getIn([statusId, 'in_reply_to_id']) as
        | string
        | null
        | undefined) ?? null,
  );
  const contextLoaded = useAppSelector(
    (state) => !!state.contexts.loadedRoots[statusId],
  );
  const ancestorsIds = useAppSelector((state) =>
    inReplyToId ? getAncestorsIds(state, inReplyToId) : NO_IDS,
  );
  const descendantsIds = useAppSelector((state) =>
    getDescendantsIds(state, statusId),
  );
  const statuses = useAppSelector((state) => state.statuses);
  const accounts = useAppSelector((state) => state.accounts);
  const polls = useAppSelector((state) => state.polls);

  useEffect(() => {
    if (!contextLoaded) void dispatch(fetchContext({ statusId }));
  }, [dispatch, statusId, contextLoaded]);

  const posts = useMemo(
    () =>
      toCapturePosts(
        { statuses, accounts, polls },
        threadOrder({ ancestorsIds, statusId, descendantsIds }),
      ),
    [statuses, accounts, polls, ancestorsIds, statusId, descendantsIds],
  );

  return {
    loading: !contextLoaded,
    ancestorsIds,
    descendantsIds,
    posts,
  };
};
