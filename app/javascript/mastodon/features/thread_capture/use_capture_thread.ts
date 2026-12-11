import { useCallback, useEffect, useMemo, useState } from 'react';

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
  loadFailed: boolean;
  retry: () => void;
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

  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (contextLoaded) return;

    let active = true;
    setLoadFailed(false);

    void dispatch(fetchContext({ statusId })).then((result) => {
      if (active && fetchContext.rejected.match(result)) setLoadFailed(true);
    });

    return () => {
      active = false;
    };
  }, [dispatch, statusId, contextLoaded, attempt]);

  const retry = useCallback(() => {
    setAttempt((count) => count + 1);
  }, []);

  const posts = useMemo(
    () =>
      toCapturePosts(
        { statuses, accounts, polls },
        threadOrder({ ancestorsIds, statusId, descendantsIds }),
      ),
    [statuses, accounts, polls, ancestorsIds, statusId, descendantsIds],
  );

  return {
    loading: !contextLoaded && !loadFailed,
    loadFailed: !contextLoaded && loadFailed,
    retry,
    ancestorsIds,
    descendantsIds,
    posts,
  };
};
