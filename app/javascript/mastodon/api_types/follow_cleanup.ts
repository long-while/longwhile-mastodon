import type { ApiAccountJSON } from './accounts';

export type FollowCleanupFilter =
  | 'mutual'
  | 'followers_only'
  | 'following_only';

export type FollowCleanupOperation = 'unfollow' | 'remove_follower' | 'sever';

export type FollowCleanupCounts = Record<FollowCleanupFilter, number>;

export interface ApiFollowCleanupListJSON {
  filter: FollowCleanupFilter;
  counts: FollowCleanupCounts;
  truncated: boolean;
  accounts: ApiAccountJSON[];
}

export interface ApiFollowCleanupResultJSON {
  operation: FollowCleanupOperation;
  succeeded: number;
  skipped: number;
  failed: number;
  succeeded_ids: string[];
  skipped_ids: string[];
  failed_ids: string[];
  counts: FollowCleanupCounts;
}
