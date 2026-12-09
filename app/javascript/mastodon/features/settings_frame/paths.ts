export const SETTINGS_FRAME_PREFIX = '/config';
const DEFAULT_INNER_PATH = '/settings/profile';

export const innerPathFor = (pathname: string, search: string): string => {
  const rest = pathname.slice(SETTINGS_FRAME_PREFIX.length);
  if (!rest || rest === '/') return DEFAULT_INNER_PATH;

  return `${rest}${search}`;
};

export const outerPathFor = (innerPath: string): string =>
  `${SETTINGS_FRAME_PREFIX}${innerPath}`;

export const interceptedPath = (
  event: Pick<
    MouseEvent,
    | 'defaultPrevented'
    | 'button'
    | 'metaKey'
    | 'ctrlKey'
    | 'shiftKey'
    | 'altKey'
    | 'target'
  >,
  current: Location,
): string | null => {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return null;

  const target = event.target as Element | null;
  if (!target || typeof target.closest !== 'function') return null;

  const link = target.closest<HTMLAnchorElement>('a[href]');
  if (!link) return null;
  if (link.target || link.hasAttribute('download')) return null;
  if (link.dataset.method || link.dataset.confirm || link.dataset.remote)
    return null;

  const url = new URL(link.getAttribute('href') ?? '', current.href);
  if (url.origin !== current.origin) return null;
  if (
    url.pathname === current.pathname &&
    url.search === current.search &&
    url.hash
  )
    return null;

  return `${url.pathname}${url.search}`;
};
