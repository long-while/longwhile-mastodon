const DETAIL_PATH = /^\/(?:@[^/]+|statuses)\/\d+\/?$/;

export const isStatusDetailPath = (pathname: string | undefined): boolean =>
  typeof pathname === 'string' && DETAIL_PATH.test(pathname);
