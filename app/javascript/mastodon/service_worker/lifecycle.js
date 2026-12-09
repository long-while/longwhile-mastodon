import { BADGE_CACHE } from './app_badge';

export const CACHE_NAME_PREFIX = 'mastodon-';
export const WEB_CACHE = `${CACHE_NAME_PREFIX}web`;
export const MEDIA_CACHE = `m${CACHE_NAME_PREFIX}media`;
const ROOT_PATH = '/';

export const handleInstall = (event) => {
  event.waitUntil(self.skipWaiting());
};

export const purgeCachedShell = async (cacheStorage) => {
  const names = await cacheStorage.keys();

  await Promise.all(names.map(async (name) => {
    const cache = await cacheStorage.open(name);
    await cache.delete(ROOT_PATH);
  }));
  await cacheStorage.delete(WEB_CACHE);
};

const enableNavigationPreload = async () => {
  await self.registration?.navigationPreload?.enable();
};

export const handleActivate = (event) => {
  event.waitUntil(Promise.all([
    self.clients.claim(),
    enableNavigationPreload().catch((error) => {
      console.warn('[sw] could not enable navigation preload', error);
    }),
    purgeCachedShell(caches).catch((error) => {
      console.warn('[sw] could not purge the cached app shell', error);
    }),
  ]));
};

const escapeHtml = (value) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export const offlineResponse = (url) => {
  const href = escapeHtml(url);
  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>연결할 수 없음</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#fff;color:#1f2329;text-align:center;padding:24px;box-sizing:border-box}
@media (prefers-color-scheme:dark){body{background:#191b22;color:#e6e8eb}}
main{max-width:320px}
h1{font-size:20px;margin:0 0 8px}
p{font-size:15px;line-height:1.5;margin:0 0 24px;opacity:.8}
a{display:inline-block;padding:12px 28px;border-radius:999px;background:#ff7f40;color:#000;font-weight:600;text-decoration:none}
</style>
</head>
<body>
<main>
<h1>서버에 연결할 수 없습니다</h1>
<p>인터넷 연결을 확인하거나 잠시 뒤 다시 시도해 주세요.</p>
<a href="${href}">다시 시도</a>
</main>
<script>addEventListener('online',function(){location.reload()})</script>
</body>
</html>`;

  return new Response(html, {
    status: 503,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
};

const notificationsGranted = () => self.Notification?.permission === 'granted';

export const clearSessionResidue = async () => {
  const steps = [async () => caches.delete(BADGE_CACHE)];

  if (notificationsGranted()) {
    steps.push(
      async () => {
        const shown = await self.registration?.getNotifications?.();
        shown?.forEach((notification) => notification.close());
      },
      async () => self.navigator?.clearAppBadge?.(),
    );
  }

  await Promise.allSettled(steps.map((step) => step()));
};

const handleSignOut = (event) => {
  const asyncResponse = fetch(event.request);

  event.respondWith(asyncResponse.then(response => {
    if (response.ok || response.type === 'opaqueredirect') {
      return Promise.all([
        caches.delete(WEB_CACHE),
        caches.delete(MEDIA_CACHE),
        indexedDB.deleteDatabase('mastodon'),
        clearSessionResidue(),
      ]).then(() => response);
    }

    return response;
  }));
};

const loadPage = async (event) => {
  try {
    const preloaded = await event.preloadResponse;
    return preloaded ?? (await fetch(event.request));
  } catch {
    return offlineResponse(event.request.url);
  }
};

const handleNavigation = (event) => {
  event.respondWith(loadPage(event));
};

export const handleFetch = (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.pathname === '/auth/sign_out') {
    handleSignOut(event);
    return;
  }

  if (request.mode === 'navigate' && request.method === 'GET' && url.origin === self.location.origin) {
    handleNavigation(event);
  }
};
