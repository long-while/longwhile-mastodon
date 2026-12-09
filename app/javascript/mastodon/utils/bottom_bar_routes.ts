const exactRoots: readonly string[] = [
  '/',
  '/home',
  '/timelines/home',
  '/public',
  '/local',
  '/pending-mentions',
  '/notifications',
  '/messages',
  '/start',
  '/start/profile',
];

const prefixRoots: readonly string[] = ['/search'];

const ADMIN_MESSAGES_PATH = '/messages/all';

const normalize = (pathname: string): string =>
  pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

const startsWithSegment = (pathname: string, prefix: string): boolean =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

export const isBottomBarRoot = (pathname: string): boolean => {
  const path = normalize(pathname);

  return (
    exactRoots.includes(path) ||
    prefixRoots.some((prefix) => startsWithSegment(path, prefix))
  );
};

export const isAdminMessagesPath = (pathname: string): boolean =>
  startsWithSegment(normalize(pathname), ADMIN_MESSAGES_PATH);

const parentRules: readonly (readonly [RegExp, string])[] = [
  [/^\/messages\/all(?:\/.*)?$/, '/messages'],
  [/^\/notifications\/requests\/[^/]+$/, '/notifications/requests'],
  [/^\/notifications\/requests$/, '/notifications'],
  [/^(\/lists\/[^/]+)\/(?:edit|members)$/, '$1'],
  [/^\/lists\/[^/]+$/, '/lists'],
  [/^\/bookmarks\/[^/]+$/, '/bookmarks'],
  [/^(\/@[^/]+\/[^/]+)\/(?:reblogs|favourites)$/, '$1'],
  [/^(\/statuses\/[^/]+)\/(?:reblogs|favourites)$/, '$1'],
  [/^\/start\/follows$/, '/start'],
];

export const backFallbackPath = (pathname: string): string => {
  const path = normalize(pathname);
  const rule = parentRules.find(([pattern]) => pattern.test(path));

  return rule ? path.replace(rule[0], rule[1]) : '/';
};
