import { SERVER_RENDERED_PREFIXES } from 'mastodon/utils/sw_navigation';

export const SETTINGS_FRAME_PREFIX = '/config';
const DEFAULT_INNER_PATH = '/settings/profile';

const FRAME_PREFIXES = [...SERVER_RENDERED_PREFIXES, '/invites'];

const isFramePath = (pathname: string): boolean =>
  FRAME_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

export const innerPathFor = (pathname: string, search: string): string => {
  const rest = pathname.slice(SETTINGS_FRAME_PREFIX.length);
  if (!rest || rest === '/') return DEFAULT_INNER_PATH;

  return `${rest}${search}`;
};

export const outerPathFor = (innerPath: string): string =>
  `${SETTINGS_FRAME_PREFIX}${innerPath}`;

export type FrameLink =
  | { kind: 'frame'; path: string }
  | { kind: 'same' }
  | { kind: 'top'; path: string };

export const classifyLink = (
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
): FrameLink | null => {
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

  const href = link.getAttribute('href') ?? '';
  if (href === '' || href === '#') return null;

  const url = new URL(href, current.href);
  if (url.origin !== current.origin) return null;

  const samePage =
    url.pathname === current.pathname && url.search === current.search;
  if (samePage && url.hash) return null;
  if (samePage) return { kind: 'same' };

  const path = `${url.pathname}${url.search}`;
  if (isFramePath(url.pathname)) return { kind: 'frame', path };

  return { kind: 'top', path: `${path}${url.hash}` };
};

export const interceptedPath = (
  event: Parameters<typeof classifyLink>[0],
  current: Location,
): string | null => {
  const link = classifyLink(event, current);

  return link?.kind === 'frame' ? link.path : null;
};
