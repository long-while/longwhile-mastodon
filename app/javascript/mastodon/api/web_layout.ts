import { apiRequest } from 'mastodon/api';

export const apiUpdateDeckLayout = (advanced: boolean) =>
  apiRequest<{ advanced_layout: boolean }>('PUT', 'web/layout', {
    data: { advanced_layout: advanced },
  });
