export const NAVIGATE_REQUEST = 'ma:navigate';

export const SERVER_RENDERED_PREFIXES = [
  '/settings',
  '/admin',
  '/auth',
  '/oauth',
  '/disputes',
  '/filters',
  '/relationships',
  '/statuses_cleanup',
  '/multi_accounts',
];

interface NavigateRequest {
  type?: unknown;
  path?: unknown;
  accountId?: unknown;
}

const isServerRendered = (pathname: string) =>
  SERVER_RENDERED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

export const toAppPath = (raw: unknown, origin: string): string | null => {
  if (typeof raw !== 'string' || raw.length === 0) return null;

  let url: URL;

  try {
    url = new URL(raw, origin);
  } catch {
    return null;
  }

  if (url.origin !== origin || isServerRendered(url.pathname)) return null;

  return `${url.pathname}${url.search}${url.hash}`;
};

let installed = false;

export interface NavigationAccountOptions {
  currentAccountId: () => string | null;
  onOtherAccount: (accountId: string, path: string) => void;
}

export const installServiceWorkerNavigation = (
  navigate: (path: string) => void,
  account?: NavigationAccountOptions,
) => {
  if (installed || !('serviceWorker' in navigator)) return;
  installed = true;

  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data as NavigateRequest | null;
    const port = event.ports[0];

    if (data?.type !== NAVIGATE_REQUEST || !port) return;

    const path = toAppPath(data.path, window.location.origin);

    port.postMessage({ ok: path !== null });

    if (path === null) return;

    const target =
      typeof data.accountId === 'string' && data.accountId
        ? data.accountId
        : null;
    const current = account?.currentAccountId() ?? null;

    if (account && target && current && target !== current) {
      account.onOtherAccount(target, path);
      return;
    }

    navigate(path);
  });
};
