import { apiRequestDelete, apiRequestPost } from 'mastodon/api';

interface ApiQueueDismissalJSON {
  status_id: string;
  queue_dismissed: boolean;
}

export const apiDismissPendingMention = (statusId: string) =>
  apiRequestPost<ApiQueueDismissalJSON>(
    `v1/statuses/${statusId}/queue_dismissal`,
  );

export const apiRestorePendingMention = (statusId: string) =>
  apiRequestDelete<ApiQueueDismissalJSON>(
    `v1/statuses/${statusId}/queue_dismissal`,
  );
