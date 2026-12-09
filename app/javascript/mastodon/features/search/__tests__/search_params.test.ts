import {
  legacyPostSearchTarget,
  searchFilterFromParam,
  searchTabFromParam,
  tabHasPostFilter,
} from '../search_params';

describe('search params', () => {
  it('reads the tab and falls back to all', () => {
    expect(searchTabFromParam('statuses')).toBe('statuses');
    expect(searchTabFromParam('accounts')).toBe('accounts');
    expect(searchTabFromParam('bogus')).toBe('all');
    expect(searchTabFromParam(null)).toBe('all');
  });

  it('reads the post filter and falls back to all', () => {
    expect(searchFilterFromParam('direct')).toBe('direct');
    expect(searchFilterFromParam('bookmarks')).toBe('all');
    expect(searchFilterFromParam(undefined)).toBe('all');
  });

  it('offers the post filter only where posts are listed', () => {
    expect(tabHasPostFilter('all')).toBe(true);
    expect(tabHasPostFilter('statuses')).toBe(true);
    expect(tabHasPostFilter('accounts')).toBe(false);
    expect(tabHasPostFilter('hashtags')).toBe(false);
  });

  it('sends the old post search address to the posts tab', () => {
    expect(
      legacyPostSearchTarget('?q=%20hello%20&filter=mentions&source=bookmarks'),
    ).toEqual({
      pathname: '/search',
      search: '?type=statuses&q=hello&filter=mentions',
    });
  });

  it('drops an empty query and the default filter', () => {
    expect(legacyPostSearchTarget('?filter=all')).toEqual({
      pathname: '/search',
      search: '?type=statuses',
    });
  });
});
