import type {
  ApiFollowCleanupResultJSON,
  FollowCleanupCounts,
  FollowCleanupFilter,
  FollowCleanupOperation,
} from 'mastodon/api_types/follow_cleanup';

export const FOLLOW_CLEANUP_FILTERS: readonly FollowCleanupFilter[] = [
  'mutual',
  'followers_only',
  'following_only',
];

export const FOLLOW_CLEANUP_BATCH_SIZE = 200;

export const OPERATIONS_BY_FILTER: Record<
  FollowCleanupFilter,
  readonly FollowCleanupOperation[]
> = {
  mutual: ['unfollow', 'sever'],
  followers_only: ['remove_follower'],
  following_only: ['unfollow'],
};

export const DANGEROUS_OPERATIONS: ReadonlySet<FollowCleanupOperation> =
  new Set<FollowCleanupOperation>(['remove_follower', 'sever']);

export const EMPTY_COUNTS: FollowCleanupCounts = {
  mutual: 0,
  followers_only: 0,
  following_only: 0,
};

export const isFollowCleanupFilter = (
  value: unknown,
): value is FollowCleanupFilter =>
  typeof value === 'string' &&
  (FOLLOW_CLEANUP_FILTERS as readonly string[]).includes(value);

export const filterFromSearch = (search: string): FollowCleanupFilter => {
  const tab = new URLSearchParams(search).get('tab');

  return isFollowCleanupFilter(tab) ? tab : 'mutual';
};

export interface SearchableAccount {
  id: string;
  acct: string;
  username: string;
  display_name: string;
}

export const normalizeQuery = (query: string): string =>
  query.normalize('NFC').trim().replace(/^@+/, '').toLowerCase();

export const matchesQuery = (
  account: SearchableAccount,
  normalizedQuery: string,
): boolean => {
  if (!normalizedQuery) return true;

  return [account.display_name, account.acct, account.username].some((field) =>
    field.normalize('NFC').toLowerCase().includes(normalizedQuery),
  );
};

export const filterAccounts = <T extends SearchableAccount>(
  accounts: readonly T[],
  query: string,
): T[] => {
  const normalized = normalizeQuery(query);
  if (!normalized) return [...accounts];

  return accounts.filter((account) => matchesQuery(account, normalized));
};

export type Selection = ReadonlySet<string>;

export type SelectionAction =
  | { type: 'toggle'; id: string }
  | { type: 'toggleAll'; ids: readonly string[] }
  | { type: 'remove'; ids: readonly string[] }
  | { type: 'clear' };

export const isAllSelected = (
  ids: readonly string[],
  selection: Selection,
): boolean => ids.length > 0 && ids.every((id) => selection.has(id));

const withIds = (selection: Selection, ids: readonly string[]): Selection => {
  const next = new Set(selection);
  ids.forEach((id) => next.add(id));
  return next;
};

const withoutIds = (
  selection: Selection,
  ids: readonly string[],
): Selection => {
  const next = new Set(selection);
  ids.forEach((id) => next.delete(id));
  return next;
};

export const selectionReducer = (
  selection: Selection,
  action: SelectionAction,
): Selection => {
  switch (action.type) {
    case 'toggle':
      return selection.has(action.id)
        ? withoutIds(selection, [action.id])
        : withIds(selection, [action.id]);
    case 'toggleAll':
      return isAllSelected(action.ids, selection)
        ? withoutIds(selection, action.ids)
        : withIds(selection, action.ids);
    case 'remove':
      return action.ids.some((id) => selection.has(id))
        ? withoutIds(selection, action.ids)
        : selection;
    case 'clear':
      return selection.size === 0 ? selection : new Set<string>();
  }
};

export const chunkIds = (
  ids: readonly string[],
  size: number = FOLLOW_CLEANUP_BATCH_SIZE,
): string[][] => {
  if (size < 1) throw new RangeError('chunk size must be positive');

  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
};

export interface CleanupOutcome {
  operation: FollowCleanupOperation;
  succeededIds: string[];
  skippedIds: string[];
  failedIds: string[];
  counts: FollowCleanupCounts | null;
  error: unknown;
}

export const emptyOutcome = (
  operation: FollowCleanupOperation,
): CleanupOutcome => ({
  operation,
  succeededIds: [],
  skippedIds: [],
  failedIds: [],
  counts: null,
  error: null,
});

export const addResult = (
  outcome: CleanupOutcome,
  result: ApiFollowCleanupResultJSON,
): CleanupOutcome => ({
  ...outcome,
  succeededIds: [...outcome.succeededIds, ...result.succeeded_ids],
  skippedIds: [...outcome.skippedIds, ...result.skipped_ids],
  failedIds: [...outcome.failedIds, ...result.failed_ids],
  counts: result.counts,
});

export const addFailedChunk = (
  outcome: CleanupOutcome,
  ids: readonly string[],
  error: unknown,
): CleanupOutcome => ({
  ...outcome,
  failedIds: [...outcome.failedIds, ...ids],
  error: outcome.error ?? error,
});

export const resolvedIds = (outcome: CleanupOutcome): string[] => [
  ...outcome.succeededIds,
  ...outcome.skippedIds,
];

export type OutcomeSummary =
  | { kind: 'done'; succeeded: number }
  | { kind: 'partial'; succeeded: number; failed: number }
  | { kind: 'failed'; failed: number }
  | { kind: 'nothing' };

export const summarizeOutcome = (outcome: CleanupOutcome): OutcomeSummary => {
  const succeeded = outcome.succeededIds.length;
  const failed = outcome.failedIds.length;

  if (failed === 0) {
    return succeeded > 0 ? { kind: 'done', succeeded } : { kind: 'nothing' };
  }

  return succeeded > 0
    ? { kind: 'partial', succeeded, failed }
    : { kind: 'failed', failed };
};

export const withoutAccounts = <T extends { id: string }>(
  accounts: readonly T[],
  ids: readonly string[],
): T[] => {
  if (ids.length === 0) return [...accounts];

  const gone = new Set(ids);
  return accounts.filter((account) => !gone.has(account.id));
};
