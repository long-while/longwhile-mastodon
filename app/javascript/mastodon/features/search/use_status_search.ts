import { useCallback, useEffect, useReducer, useRef } from 'react';

import { importFetchedStatuses } from 'mastodon/actions/importer';
import { apiSearchStatuses } from 'mastodon/api/status_search';
import type { StatusSearchQuery } from 'mastodon/api/status_search';
import { useAppDispatch } from 'mastodon/store';

interface State {
  statusIds: string[];
  next: string | undefined;
  isLoading: boolean;
  loaded: boolean;
  error: string | null;
}

type Action =
  | { type: 'reset' }
  | { type: 'start' }
  | {
      type: 'success';
      ids: string[];
      next: string | undefined;
      append: boolean;
    }
  | { type: 'failure'; error: string };

const initialState: State = {
  statusIds: [],
  next: undefined,
  isLoading: false,
  loaded: false,
  error: null,
};

const reducer = (state: State, action: Action): State => {
  switch (action.type) {
    case 'reset':
      return initialState;
    case 'start':
      return { ...state, isLoading: true, error: null };
    case 'success': {
      const ids = action.append
        ? [
            ...state.statusIds,
            ...action.ids.filter((id) => !state.statusIds.includes(id)),
          ]
        : action.ids;
      return {
        statusIds: ids,
        next: action.next,
        isLoading: false,
        loaded: true,
        error: null,
      };
    }
    case 'failure':
      return {
        ...state,
        isLoading: false,
        loaded: true,
        next: undefined,
        error: action.error,
      };
  }
};

const serverMessage = (error: unknown): string | null => {
  if (typeof error !== 'object' || error === null || !('response' in error)) {
    return null;
  }

  const data = (error as { response?: { data?: { error?: unknown } } }).response
    ?.data;

  const text = data?.error;

  return typeof text === 'string' && /[가-힣]/.test(text) ? text : null;
};

export const useStatusSearch = (query: StatusSearchQuery, enabled: boolean) => {
  const dispatch = useAppDispatch();
  const [state, dispatchState] = useReducer(reducer, initialState);
  const generation = useRef(0);
  const { q, filter, source } = query;

  const fetchPage = useCallback(
    async (url: string | undefined, append: boolean) => {
      const current = generation.current;
      dispatchState({ type: 'start' });

      try {
        const { statuses, next } = await apiSearchStatuses(
          { q, filter, source },
          url,
        );
        if (current !== generation.current) return;

        dispatch(importFetchedStatuses(statuses));
        dispatchState({
          type: 'success',
          ids: statuses.map((status) => status.id),
          next,
          append,
        });
      } catch (error: unknown) {
        if (current !== generation.current) return;

        dispatchState({ type: 'failure', error: serverMessage(error) ?? '' });
      }
    },
    [dispatch, q, filter, source],
  );

  useEffect(() => {
    generation.current += 1;
    dispatchState({ type: 'reset' });

    if (enabled) void fetchPage(undefined, false);
  }, [enabled, fetchPage]);

  const loadMore = useCallback(() => {
    if (!state.next || state.isLoading) return;

    void fetchPage(state.next, true);
  }, [fetchPage, state.next, state.isLoading]);

  return { ...state, loadMore };
};
