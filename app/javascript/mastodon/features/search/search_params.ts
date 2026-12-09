import { STATUS_SEARCH_FILTERS } from 'mastodon/api/status_search';
import type { StatusSearchFilter } from 'mastodon/api/status_search';

export const SEARCH_TABS = ['all', 'accounts', 'statuses', 'hashtags'] as const;
export type SearchTab = (typeof SEARCH_TABS)[number];

export const searchTabFromParam = (param?: string | null): SearchTab =>
  SEARCH_TABS.find((tab) => tab === param) ?? 'all';

export const searchFilterFromParam = (
  param?: string | null,
): StatusSearchFilter =>
  STATUS_SEARCH_FILTERS.find((filter) => filter === param) ?? 'all';

export const tabHasPostFilter = (tab: SearchTab) =>
  tab === 'all' || tab === 'statuses';

export const legacyPostSearchTarget = (search: string) => {
  const params = new URLSearchParams(search);
  const next = new URLSearchParams({ type: 'statuses' });
  const q = params.get('q')?.trim();
  const filter = searchFilterFromParam(params.get('filter'));

  if (q) next.set('q', q);
  if (filter !== 'all') next.set('filter', filter);

  return { pathname: '/search', search: `?${next.toString()}` };
};
