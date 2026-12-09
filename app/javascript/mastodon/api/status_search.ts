import api, { getLinks } from 'mastodon/api';
import type { ApiStatusJSON } from 'mastodon/api_types/statuses';

export const STATUS_SEARCH_FILTERS = [
  'all',
  'mentions',
  'direct',
  'mine',
] as const;
export type StatusSearchFilter = (typeof STATUS_SEARCH_FILTERS)[number];

export const STATUS_SEARCH_SOURCES = [
  'all',
  'bookmarks',
  'favourites',
] as const;
export type StatusSearchSource = (typeof STATUS_SEARCH_SOURCES)[number];

export const STATUS_SEARCH_MIN_LENGTH = 2;
export const STATUS_SEARCH_MAX_LENGTH = 100;

export interface StatusSearchQuery {
  q: string;
  filter: StatusSearchFilter;
  source: StatusSearchSource;
}

export const apiSearchStatuses = async (
  query: StatusSearchQuery,
  url?: string,
) => {
  const response = await api().request<ApiStatusJSON[]>({
    method: 'GET',
    url: url ?? '/api/v1/statuses/search',
    params: url
      ? undefined
      : {
          ...(query.q && { q: query.q }),
          filter: query.filter,
          source: query.source,
        },
  });

  const next = getLinks(response).refs.find((link) => link.rel === 'next');

  return { statuses: response.data, next: next?.uri };
};
