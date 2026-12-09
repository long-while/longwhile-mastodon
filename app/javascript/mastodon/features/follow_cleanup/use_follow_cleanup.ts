import { useCallback, useEffect, useRef, useState } from 'react';

import { importFetchedAccounts } from 'mastodon/actions/importer';
import {
  apiApplyFollowCleanup,
  apiGetFollowCleanup,
} from 'mastodon/api/follow_cleanup';
import type {
  FollowCleanupCounts,
  FollowCleanupFilter,
  FollowCleanupOperation,
} from 'mastodon/api_types/follow_cleanup';
import { useAppDispatch } from 'mastodon/store';

import type { CleanupOutcome, SearchableAccount } from './logic';
import {
  EMPTY_COUNTS,
  addFailedChunk,
  addResult,
  chunkIds,
  emptyOutcome,
  resolvedIds,
  withoutAccounts,
} from './logic';

type LoadState = 'loading' | 'loaded' | 'error';

interface ListState {
  accounts: SearchableAccount[];
  counts: FollowCleanupCounts;
  truncated: boolean;
  loadState: LoadState;
}

const INITIAL_STATE: ListState = {
  accounts: [],
  counts: EMPTY_COUNTS,
  truncated: false,
  loadState: 'loading',
};

const toSearchable = ({
  id,
  acct,
  username,
  display_name,
}: SearchableAccount): SearchableAccount => ({
  id,
  acct,
  username,
  display_name,
});

const sendInChunks = async (
  operation: FollowCleanupOperation,
  ids: readonly string[],
): Promise<CleanupOutcome> => {
  let outcome = emptyOutcome(operation);

  for (const chunk of chunkIds(ids)) {
    try {
      outcome = addResult(
        outcome,
        await apiApplyFollowCleanup(operation, chunk),
      );
    } catch (error: unknown) {
      outcome = addFailedChunk(outcome, chunk, error);
    }
  }

  return outcome;
};

const useListLoader = (filter: FollowCleanupFilter) => {
  const dispatch = useAppDispatch();
  const [state, setState] = useState<ListState>(INITIAL_STATE);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    setState((previous) => ({ ...previous, loadState: 'loading' }));

    try {
      const data = await apiGetFollowCleanup(filter);
      if (request !== requestRef.current) return;

      dispatch(importFetchedAccounts(data.accounts));
      setState({
        accounts: data.accounts.map(toSearchable),
        counts: data.counts,
        truncated: data.truncated,
        loadState: 'loaded',
      });
    } catch {
      if (request !== requestRef.current) return;
      setState((previous) => ({ ...previous, loadState: 'error' }));
    }
  }, [dispatch, filter]);

  useEffect(() => {
    setState((previous) => ({ ...previous, accounts: [] }));
    void load();
  }, [load]);

  return { state, setState, load };
};

export const useFollowCleanup = (filter: FollowCleanupFilter) => {
  const { state, setState, load } = useListLoader(filter);
  const [busy, setBusy] = useState(false);

  const apply = useCallback(
    async (operation: FollowCleanupOperation, ids: readonly string[]) => {
      setBusy(true);

      try {
        const outcome = await sendInChunks(operation, ids);
        const gone = resolvedIds(outcome);

        setState((previous) => ({
          ...previous,
          accounts: withoutAccounts(previous.accounts, gone),
          counts: outcome.counts ?? previous.counts,
        }));

        if (state.truncated && gone.length > 0) void load();

        return outcome;
      } finally {
        setBusy(false);
      }
    },
    [load, setState, state.truncated],
  );

  return { ...state, busy, apply, reload: load };
};
