import {
  backFallbackPath,
  isAdminMessagesPath,
  isBottomBarRoot,
} from '../bottom_bar_routes';

describe('isBottomBarRoot', () => {
  it.each([
    '/',
    '/home',
    '/timelines/home',
    '/public',
    '/local',
    '/pending-mentions',
    '/notifications',
    '/messages',
    '/messages/',
    '/search',
    '/search/people',
    '/start',
    '/start/profile',
  ])('treats %s as a bottom-bar root', (path) => {
    expect(isBottomBarRoot(path)).toBe(true);
  });

  it.each([
    '/bookmarks',
    '/bookmarks/12',
    '/scheduled_statuses',
    '/lists',
    '/lists/3',
    '/lists/3/members',
    '/conversations',
    '/timelines/direct',
    '/follow_requests',
    '/favourites',
    '/tags/cats',
    '/notifications/requests',
    '/messages/all',
    '/messages/all/5',
    '/messages/5',
    '/@me/favourites',
    '/searching',
    '/explore',
    '/explore/tags',
    '/explore/suggestions',
    '/start/follows',
    '/publish',
    '/@alice/109',
    '/statuses/109',
  ])('treats %s as a sub-page', (path) => {
    expect(isBottomBarRoot(path)).toBe(false);
  });
});

describe('isAdminMessagesPath', () => {
  it('matches the all-conversations screen and its rooms only', () => {
    expect(isAdminMessagesPath('/messages/all')).toBe(true);
    expect(isAdminMessagesPath('/messages/all/')).toBe(true);
    expect(isAdminMessagesPath('/messages/all/7')).toBe(true);
    expect(isAdminMessagesPath('/messages')).toBe(false);
    expect(isAdminMessagesPath('/messages/7')).toBe(false);
    expect(isAdminMessagesPath('/messages/allies')).toBe(false);
  });
});

describe('backFallbackPath', () => {
  it.each([
    ['/messages/all', '/messages'],
    ['/messages/all/', '/messages'],
    ['/messages/all/7', '/messages'],
    ['/notifications/requests', '/notifications'],
    ['/notifications/requests/4', '/notifications/requests'],
    ['/lists/new', '/lists'],
    ['/lists/3', '/lists'],
    ['/lists/3/edit', '/lists/3'],
    ['/lists/3/members', '/lists/3'],
    ['/bookmarks/12', '/bookmarks'],
    ['/@alice/109/reblogs', '/@alice/109'],
    ['/@alice/109/favourites', '/@alice/109'],
    ['/statuses/109/favourites', '/statuses/109'],
    ['/start/follows', '/start'],
  ])('sends %s up to %s when there is no in-app history', (path, parent) => {
    expect(backFallbackPath(path)).toBe(parent);
  });

  it.each([
    '/bookmarks',
    '/lists',
    '/favourites',
    '/scheduled_statuses',
    '/tags/cats',
    '/@alice/109',
    '/@alice/favourites',
    '/messages/5',
  ])('falls back to home for %s', (path) => {
    expect(backFallbackPath(path)).toBe('/');
  });
});
