import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';

import type { FollowCleanupFilter } from 'mastodon/api_types/follow_cleanup';

import type { CleanupOutcome, SearchableAccount, Selection } from './logic';
import {
  filterAccounts,
  isAllSelected,
  resolvedIds,
  selectionReducer,
} from './logic';

const EMPTY_SELECTION: Selection = new Set<string>();

export const useSelection = (
  filter: FollowCleanupFilter,
  accounts: readonly SearchableAccount[],
) => {
  const [query, setQuery] = useState('');
  const [selection, dispatch] = useReducer(selectionReducer, EMPTY_SELECTION);

  useEffect(() => {
    dispatch({ type: 'clear' });
    setQuery('');
  }, [filter]);

  const visible = useMemo(
    () => filterAccounts(accounts, query),
    [accounts, query],
  );
  const visibleIds = useMemo(() => visible.map(({ id }) => id), [visible]);

  const selectedIds = useMemo(
    () => accounts.filter(({ id }) => selection.has(id)).map(({ id }) => id),
    [accounts, selection],
  );

  const toggle = useCallback((id: string) => {
    dispatch({ type: 'toggle', id });
  }, []);

  const toggleAll = useCallback(() => {
    dispatch({ type: 'toggleAll', ids: visibleIds });
  }, [visibleIds]);

  const settle = useCallback((outcome: CleanupOutcome) => {
    dispatch({ type: 'remove', ids: resolvedIds(outcome) });
  }, []);

  return {
    query,
    setQuery,
    selection,
    visibleIds,
    selectedIds,
    allSelected: isAllSelected(visibleIds, selection),
    someSelected: visibleIds.some((id) => selection.has(id)),
    toggle,
    toggleAll,
    settle,
  };
};
