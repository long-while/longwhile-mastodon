import type { ApiFollowCleanupResultJSON } from 'mastodon/api_types/follow_cleanup';

import type { SearchableAccount, Selection } from '../logic';
import {
  FOLLOW_CLEANUP_BATCH_SIZE,
  OPERATIONS_BY_FILTER,
  addFailedChunk,
  addResult,
  chunkIds,
  emptyOutcome,
  filterAccounts,
  filterFromSearch,
  isAllSelected,
  isFollowCleanupFilter,
  normalizeQuery,
  resolvedIds,
  selectionReducer,
  summarizeOutcome,
  withoutAccounts,
} from '../logic';

const account = (
  id: string,
  username: string,
  displayName: string,
): SearchableAccount => ({
  id,
  acct: username,
  username,
  display_name: displayName,
});

const accounts = [
  account('1', 'alice', '앨리스'),
  account('2', 'bob', 'Bob the Builder'),
  account('3', 'chulsoo', '김철수'),
];

const result = (
  overrides: Partial<ApiFollowCleanupResultJSON>,
): ApiFollowCleanupResultJSON => ({
  operation: 'unfollow',
  succeeded: 0,
  skipped: 0,
  failed: 0,
  succeeded_ids: [],
  skipped_ids: [],
  failed_ids: [],
  counts: { mutual: 0, followers_only: 0, following_only: 0 },
  ...overrides,
});

describe('filters and tabs', () => {
  it('recognises only the three lists', () => {
    expect(isFollowCleanupFilter('mutual')).toBe(true);
    expect(isFollowCleanupFilter('followers_only')).toBe(true);
    expect(isFollowCleanupFilter('following_only')).toBe(true);
    expect(isFollowCleanupFilter('blocked')).toBe(false);
    expect(isFollowCleanupFilter(undefined)).toBe(false);
  });

  it('reads the tab from the address and falls back to mutual', () => {
    expect(filterFromSearch('?tab=followers_only')).toBe('followers_only');
    expect(filterFromSearch('?tab=nope')).toBe('mutual');
    expect(filterFromSearch('')).toBe('mutual');
  });

  it('offers both actions only on the mutual tab', () => {
    expect(OPERATIONS_BY_FILTER.mutual).toEqual(['unfollow', 'sever']);
    expect(OPERATIONS_BY_FILTER.followers_only).toEqual(['remove_follower']);
    expect(OPERATIONS_BY_FILTER.following_only).toEqual(['unfollow']);
  });
});

describe('search', () => {
  it('ignores case, surrounding spaces and leading @', () => {
    expect(normalizeQuery('  @@Bob ')).toBe('bob');
  });

  it('matches display names and handles', () => {
    expect(filterAccounts(accounts, 'builder').map(({ id }) => id)).toEqual([
      '2',
    ]);
    expect(filterAccounts(accounts, '@ali').map(({ id }) => id)).toEqual(['1']);
    expect(filterAccounts(accounts, '철수').map(({ id }) => id)).toEqual(['3']);
  });

  it('matches Hangul typed in decomposed form', () => {
    expect(
      filterAccounts(accounts, '철수'.normalize('NFD')).map(({ id }) => id),
    ).toEqual(['3']);
  });

  it('returns everyone for an empty query without sharing the array', () => {
    const all = filterAccounts(accounts, '   ');

    expect(all).toEqual(accounts);
    expect(all).not.toBe(accounts);
  });
});

describe('selection', () => {
  const empty: Selection = new Set<string>();

  it('toggles one row on and off', () => {
    const once = selectionReducer(empty, { type: 'toggle', id: '1' });
    const twice = selectionReducer(once, { type: 'toggle', id: '1' });

    expect([...once]).toEqual(['1']);
    expect(twice.size).toBe(0);
  });

  it('selects every visible row, then clears only those rows', () => {
    const start = new Set(['9']);
    const all = selectionReducer(start, { type: 'toggleAll', ids: ['1', '2'] });

    expect([...all].sort()).toEqual(['1', '2', '9']);
    expect(isAllSelected(['1', '2'], all)).toBe(true);

    const cleared = selectionReducer(all, {
      type: 'toggleAll',
      ids: ['1', '2'],
    });

    expect([...cleared]).toEqual(['9']);
  });

  it('completes a partial selection instead of clearing it', () => {
    const partial = new Set(['1']);
    const next = selectionReducer(partial, {
      type: 'toggleAll',
      ids: ['1', '2'],
    });

    expect([...next].sort()).toEqual(['1', '2']);
  });

  it('never calls an empty list fully selected', () => {
    expect(isAllSelected([], new Set(['1']))).toBe(false);
  });

  it('drops removed ids and keeps the same object when nothing changes', () => {
    const selection = new Set(['1', '2']);

    expect([
      ...selectionReducer(selection, { type: 'remove', ids: ['2', '3'] }),
    ]).toEqual(['1']);
    expect(selectionReducer(selection, { type: 'remove', ids: ['4'] })).toBe(
      selection,
    );
    expect(selectionReducer(empty, { type: 'clear' })).toBe(empty);
    expect(selectionReducer(selection, { type: 'clear' }).size).toBe(0);
  });

  it('does not mutate the previous selection', () => {
    const selection = new Set(['1']);
    selectionReducer(selection, { type: 'toggle', id: '2' });

    expect([...selection]).toEqual(['1']);
  });
});

describe('batches and outcomes', () => {
  it('splits ids into server-sized batches', () => {
    const ids = Array.from(
      { length: FOLLOW_CLEANUP_BATCH_SIZE * 2 + 1 },
      (_, i) => String(i),
    );
    const chunks = chunkIds(ids);

    expect(chunks.map((chunk) => chunk.length)).toEqual([
      FOLLOW_CLEANUP_BATCH_SIZE,
      FOLLOW_CLEANUP_BATCH_SIZE,
      1,
    ]);
    expect(chunks.flat()).toEqual(ids);
    expect(chunkIds([])).toEqual([]);
    expect(() => chunkIds(['1'], 0)).toThrow(RangeError);
  });

  it('adds up results and keeps the latest counts', () => {
    const first = addResult(
      emptyOutcome('unfollow'),
      result({
        succeeded_ids: ['1'],
        skipped_ids: ['2'],
        counts: { mutual: 5, followers_only: 1, following_only: 0 },
      }),
    );
    const second = addResult(
      first,
      result({
        succeeded_ids: ['3'],
        failed_ids: ['4'],
        counts: { mutual: 4, followers_only: 2, following_only: 0 },
      }),
    );

    expect(second.succeededIds).toEqual(['1', '3']);
    expect(second.skippedIds).toEqual(['2']);
    expect(second.failedIds).toEqual(['4']);
    expect(second.counts).toEqual({
      mutual: 4,
      followers_only: 2,
      following_only: 0,
    });
    expect(resolvedIds(second)).toEqual(['1', '3', '2']);
  });

  it('counts a whole failed request as failed and keeps the first error', () => {
    const firstError = new Error('first');
    const outcome = addFailedChunk(
      addFailedChunk(emptyOutcome('sever'), ['1', '2'], firstError),
      ['3'],
      new Error('second'),
    );

    expect(outcome.failedIds).toEqual(['1', '2', '3']);
    expect(outcome.error).toBe(firstError);
    expect(outcome.counts).toBeNull();
  });

  it('summarises what to tell the user', () => {
    const base = emptyOutcome('remove_follower');

    expect(summarizeOutcome({ ...base, succeededIds: ['1', '2'] })).toEqual({
      kind: 'done',
      succeeded: 2,
    });
    expect(
      summarizeOutcome({ ...base, succeededIds: ['1'], failedIds: ['2'] }),
    ).toEqual({ kind: 'partial', succeeded: 1, failed: 1 });
    expect(summarizeOutcome({ ...base, failedIds: ['2'] })).toEqual({
      kind: 'failed',
      failed: 1,
    });
    expect(summarizeOutcome({ ...base, skippedIds: ['3'] })).toEqual({
      kind: 'nothing',
    });
  });

  it('removes finished rows from the list', () => {
    expect(withoutAccounts(accounts, ['1', '3']).map(({ id }) => id)).toEqual([
      '2',
    ]);
    expect(withoutAccounts(accounts, [])).toEqual(accounts);
  });
});
