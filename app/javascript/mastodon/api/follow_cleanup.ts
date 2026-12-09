import { apiRequestGet, apiRequestPost } from 'mastodon/api';
import type {
  ApiFollowCleanupListJSON,
  ApiFollowCleanupResultJSON,
  FollowCleanupFilter,
  FollowCleanupOperation,
} from 'mastodon/api_types/follow_cleanup';

export const apiGetFollowCleanup = (filter: FollowCleanupFilter) =>
  apiRequestGet<ApiFollowCleanupListJSON>('v1/follow_cleanup', { filter });

export const apiApplyFollowCleanup = (
  operation: FollowCleanupOperation,
  accountIds: string[],
) =>
  apiRequestPost<ApiFollowCleanupResultJSON>('v1/follow_cleanup', {
    operation,
    account_ids: accountIds,
  });
