import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { handleActivate, handleFetch, handleInstall, MEDIA_CACHE, offlineResponse, purgeCachedShell, WEB_CACHE } from '../lifecycle';

const fakeCacheStorage = (names) => {
  const caches = new Map(names.map((name) => [name, { delete: vi.fn(() => Promise.resolve(true)) }]));

  return {
    caches,
    keys: vi.fn(() => Promise.resolve([...caches.keys()])),
    open: vi.fn((name) => Promise.resolve(caches.get(name))),
    delete: vi.fn(() => Promise.resolve(true)),
  };
};

const fetchEvent = (url, { mode = 'navigate', method = 'GET' } = {}) => {
  const event = {
    request: { url, mode, method },
    respondWith: vi.fn((promise) => {
      event.response = promise;
    }),
  };

  return event;
};

describe('service worker lifecycle', () => {
  beforeEach(() => {
    self.skipWaiting = vi.fn(() => Promise.resolve());
    self.clients = { claim: vi.fn(() => Promise.resolve()) };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('activates a new worker right away without fetching the app shell', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    let pending;

    handleInstall({ waitUntil: (promise) => { pending = promise; } });
    await pending;

    expect(self.skipWaiting).toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('claims open pages and purges the cached shell on activate', async () => {
    const storage = fakeCacheStorage(['mastodon-web', 'mastodon-fonts']);
    vi.stubGlobal('caches', storage);
    let pending;

    handleActivate({ waitUntil: (promise) => { pending = promise; } });
    await pending;

    expect(self.clients.claim).toHaveBeenCalled();
    expect(storage.caches.get('mastodon-fonts').delete).toHaveBeenCalledWith('/');
    expect(storage.delete).toHaveBeenCalledWith(WEB_CACHE);
  });

  it('removes "/" from every cache, including old cache names', async () => {
    const storage = fakeCacheStorage(['mastodon-web', 'mastodon-web-v0', 'mmastodon-media']);

    await purgeCachedShell(storage);

    for (const cache of storage.caches.values()) {
      expect(cache.delete).toHaveBeenCalledWith('/');
    }
  });

  it('passes successful page loads through untouched and does not cache them', async () => {
    const page = new Response('<html></html>');
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(page)));
    const putSpy = vi.fn();
    vi.stubGlobal('caches', { open: vi.fn(() => Promise.resolve({ put: putSpy })) });
    const event = fetchEvent(`${self.location.origin}/home`);

    handleFetch(event);

    expect(await event.response).toBe(page);
    expect(putSpy).not.toHaveBeenCalled();
  });

  it('turns on navigation preload when it activates', async () => {
    const enable = vi.fn(() => Promise.resolve());
    self.registration = { navigationPreload: { enable } };
    vi.stubGlobal('caches', fakeCacheStorage([]));
    let pending;

    handleActivate({ waitUntil: (promise) => { pending = promise; } });
    await pending;

    expect(enable).toHaveBeenCalled();
    delete self.registration;
  });

  it('uses the preloaded page instead of fetching it again', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const page = new Response('<html>preloaded</html>');
    const event = fetchEvent(`${self.location.origin}/home`);
    event.preloadResponse = Promise.resolve(page);

    handleFetch(event);

    expect(await event.response).toBe(page);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('shows the offline page when the preloaded request fails', async () => {
    const event = fetchEvent(`${self.location.origin}/home`);
    event.preloadResponse = Promise.reject(new TypeError('Failed to fetch'));

    handleFetch(event);

    expect((await event.response).status).toBe(503);
  });

  it('shows the Korean offline page when a page load fails on the network', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
    const event = fetchEvent(`${self.location.origin}/messages/1`);

    handleFetch(event);
    const response = await event.response;
    const body = await response.text();

    expect(response.status).toBe(503);
    expect(body).toContain('서버에 연결할 수 없습니다');
    expect(body).toContain(`href="${self.location.origin}/messages/1"`);
  });

  it('leaves API requests and other origins alone', () => {
    const api = fetchEvent(`${self.location.origin}/api/v1/timelines/home`, { mode: 'cors' });
    const other = fetchEvent('https://example.com/');
    const post = fetchEvent(`${self.location.origin}/auth/sign_in`, { method: 'POST' });

    [api, other, post].forEach((event) => handleFetch(event));

    expect(api.respondWith).not.toHaveBeenCalled();
    expect(other.respondWith).not.toHaveBeenCalled();
    expect(post.respondWith).not.toHaveBeenCalled();
  });

  it('escapes the retry link', async () => {
    const body = await offlineResponse('https://x.test/"><script>').text();

    expect(body).not.toContain('"><script>');
  });

  it('clears local data after signing out', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 200 }))));
    const storage = { delete: vi.fn(() => Promise.resolve(true)) };
    vi.stubGlobal('caches', storage);
    vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
    const event = fetchEvent(`${self.location.origin}/auth/sign_out`, { method: 'DELETE', mode: 'cors' });

    handleFetch(event);
    await event.response;

    expect(storage.delete).toHaveBeenCalledWith(WEB_CACHE);
    expect(indexedDB.deleteDatabase).toHaveBeenCalledWith('mastodon');
  });

  it('drops cached images on sign-out but keeps the push suppression cache', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 200 }))));
    const storage = { delete: vi.fn(() => Promise.resolve(true)) };
    vi.stubGlobal('caches', storage);
    vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
    const event = fetchEvent(`${self.location.origin}/auth/sign_out`, { method: 'DELETE', mode: 'cors' });

    handleFetch(event);
    await event.response;

    expect(MEDIA_CACHE).toBe('mmastodon-media');
    expect(storage.delete).toHaveBeenCalledWith(MEDIA_CACHE);
    expect(storage.delete).not.toHaveBeenCalledWith('mastodon-push-suppression');
  });

  it('also drops the badge cache, closes shown notifications and clears the badge on sign-out', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 200 }))));
    const storage = { delete: vi.fn(() => Promise.resolve(true)) };
    vi.stubGlobal('caches', storage);
    vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
    const shown = { close: vi.fn() };
    vi.stubGlobal('Notification', { permission: 'granted' });
    self.registration = { getNotifications: vi.fn(() => Promise.resolve([shown])) };
    const clearAppBadge = vi.fn(() => Promise.resolve());
    Object.defineProperty(self.navigator, 'clearAppBadge', { configurable: true, value: clearAppBadge });
    const event = fetchEvent(`${self.location.origin}/auth/sign_out`, { method: 'DELETE', mode: 'cors' });

    handleFetch(event);
    await event.response;

    expect(storage.delete).toHaveBeenCalledWith('mastodon-app-badge');
    expect(shown.close).toHaveBeenCalled();
    expect(clearAppBadge).toHaveBeenCalled();
    delete self.registration;
    delete self.navigator.clearAppBadge;
  });

  it('still finishes sign-out when clearing the notifications fails', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 200 }))));
    vi.stubGlobal('caches', { delete: vi.fn(() => Promise.resolve(true)) });
    vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
    vi.stubGlobal('Notification', { permission: 'granted' });
    self.registration = { getNotifications: vi.fn(() => Promise.reject(new Error('boom'))) };
    const event = fetchEvent(`${self.location.origin}/auth/sign_out`, { method: 'DELETE', mode: 'cors' });

    handleFetch(event);

    await expect(event.response).resolves.toBeInstanceOf(Response);
    delete self.registration;
  });

  it('leaves notifications and the badge alone without notification permission', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 200 }))));
    const storage = { delete: vi.fn(() => Promise.resolve(true)) };
    vi.stubGlobal('caches', storage);
    vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
    vi.stubGlobal('Notification', { permission: 'default' });
    const getNotifications = vi.fn(() => Promise.resolve([]));
    self.registration = { getNotifications };
    const clearAppBadge = vi.fn(() => Promise.resolve());
    Object.defineProperty(self.navigator, 'clearAppBadge', { configurable: true, value: clearAppBadge });
    const event = fetchEvent(`${self.location.origin}/auth/sign_out`, { method: 'DELETE', mode: 'cors' });

    handleFetch(event);
    await event.response;

    expect(storage.delete).toHaveBeenCalledWith('mastodon-app-badge');
    expect(getNotifications).not.toHaveBeenCalled();
    expect(clearAppBadge).not.toHaveBeenCalled();
    delete self.registration;
    delete self.navigator.clearAppBadge;
  });

  it('keeps cached images when sign-out fails', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('', { status: 500 }))));
    const storage = { delete: vi.fn(() => Promise.resolve(true)) };
    vi.stubGlobal('caches', storage);
    const event = fetchEvent(`${self.location.origin}/auth/sign_out`, { method: 'DELETE', mode: 'cors' });

    handleFetch(event);
    await event.response;

    expect(storage.delete).not.toHaveBeenCalled();
  });
});
