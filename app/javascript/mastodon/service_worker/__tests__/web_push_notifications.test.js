import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BADGE_KEY } from '../app_badge';
import { MAX_CONSECUTIVE } from '../push_suppression';
import {
  buildFallbackOptions,
  buildOptions,
  handleNotificationClick,
  handlePush,
  titleFor,
} from '../web_push_notifications';

vi.mock('virtual:mastodon-sw-locales', async () => {
  const path = await import('node:path');
  const { buildServiceWorkerLocales } = await import('../../../../../config/vite/plugin-sw-locales');

  return {
    // eslint-disable-next-line no-undef
    default: buildServiceWorkerLocales(path.resolve(__dirname, '../../locales')),
  };
});

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36';
const COUNTER_KEY = '/__push_suppressed_count';

const pushData = (overrides = {}) => ({
  access_token: 'token',
  notification_id: '10',
  preferred_locale: 'ko',
  title: 'fallback title',
  body: 'fallback body',
  icon: '/icon.png',
  account_id: '1',
  notification_type: 'favourite',
  dm_room_id: null,
  ...overrides,
});

const apiStatus = (overrides = {}) => ({
  id: '99',
  content: '<p>hello</p>',
  spoiler_text: '',
  sensitive: false,
  visibility: 'public',
  media_attachments: [],
  account: { acct: 'alice' },
  ...overrides,
});

const apiNotification = (overrides = {}) => ({
  id: '10',
  type: 'favourite',
  created_at: '2026-01-01T00:00:00.000Z',
  account: { id: '2', acct: 'bob', username: 'bob', display_name: 'Bob', avatar_static: '/bob.png' },
  status: apiStatus(),
  ...overrides,
});

const createCaches = () => {
  const store = new Map();
  const cache = {
    match: (key) => Promise.resolve(store.has(key) ? new Response(store.get(key)) : undefined),
    put: async (key, response) => {
      store.set(key, await response.text());
    },
  };

  return { store, storage: { open: vi.fn(() => Promise.resolve(cache)) } };
};

const focusedClient = (reply) => ({
  focused: true,
  postMessage: vi.fn((_message, [port]) => port.postMessage(reply)),
});

const activeReply = (overrides = {}) => ({
  accountId: '1',
  path: '/home',
  hasFocus: true,
  visible: true,
  lastInteractionAt: Date.now(),
  suppressEnabled: true,
  streamConnected: true,
  ...overrides,
});

const runPush = async (push) => {
  let pending;
  const event = {
    data: { json: () => push },
    waitUntil: (promise) => {
      pending = promise;
    },
  };

  handlePush(event);
  await pending;
};

describe('handlePush', () => {
  let showNotification;
  let shownNotifications;
  let clientList;
  let cacheState;
  let notificationResponse;

  beforeEach(() => {
    showNotification = vi.fn(() => Promise.resolve());
    shownNotifications = [];
    clientList = [];
    cacheState = createCaches();
    notificationResponse = apiNotification();

    self.registration = {
      showNotification,
      getNotifications: vi.fn(() => Promise.resolve(shownNotifications)),
    };
    self.clients = { matchAll: vi.fn(() => Promise.resolve(clientList)) };

    vi.stubGlobal('caches', cacheState.storage);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({
      ok: true,
      json: () => Promise.resolve(notificationResponse),
    })));
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(CHROME);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does not show a suppressed push and counts it', async () => {
    clientList = [focusedClient(activeReply())];

    await runPush(pushData());

    expect(showNotification).not.toHaveBeenCalled();
    expect(cacheState.store.get(COUNTER_KEY)).toBe('1');
  });

  it('shows an unsuppressed push with a Korean title and resets the counter', async () => {
    cacheState.store.set(COUNTER_KEY, '3');

    await runPush(pushData());

    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(showNotification.mock.calls[0][0]).toBe('Bob 님이 내 게시물을 마음에 들어 합니다');
    expect(cacheState.store.get(COUNTER_KEY)).toBe('0');
  });

  it('shows the push when the cache cannot be opened', async () => {
    clientList = [focusedClient(activeReply())];
    cacheState.storage.open.mockRejectedValue(new Error('quota'));

    await runPush(pushData());

    expect(showNotification).toHaveBeenCalledTimes(1);
  });

  it('lets the sixth consecutive push through', async () => {
    clientList = [focusedClient(activeReply())];

    for (let i = 0; i < MAX_CONSECUTIVE; i += 1) {
      await runPush(pushData());
    }

    expect(showNotification).not.toHaveBeenCalled();
    expect(cacheState.store.get(COUNTER_KEY)).toBe(String(MAX_CONSECUTIVE));

    await runPush(pushData());

    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(cacheState.store.get(COUNTER_KEY)).toBe('0');
  });

  it('shows the push when the focused tab reports that its stream is down', async () => {
    clientList = [focusedClient(activeReply({ streamConnected: false }))];

    await runPush(pushData());

    expect(showNotification).toHaveBeenCalledTimes(1);
  });

  it('shows a legacy room-less DM even while the app is in use', async () => {
    clientList = [focusedClient(activeReply())];

    await runPush(pushData({ notification_type: 'mention', direct: true }));

    expect(showNotification).toHaveBeenCalledTimes(1);
  });

  it('shows a follow notification that has no status without throwing', async () => {
    notificationResponse = apiNotification({ type: 'follow', status: null });

    await runPush(pushData({ notification_type: 'follow' }));

    expect(showNotification).toHaveBeenCalledTimes(1);

    const [title, options] = showNotification.mock.calls[0];

    expect(title).toBe('Bob 님이 나를 팔로우했습니다');
    expect(options.data.url).toBe('/@bob');
    expect(options.actions).toBeUndefined();
  });

  it('labels the expand action of a content-warned post with a real translation', async () => {
    notificationResponse = apiNotification({
      type: 'mention',
      status: apiStatus({ spoiler_text: '스포일러' }),
    });

    await runPush(pushData({ notification_type: 'mention' }));

    const [title, options] = showNotification.mock.calls[0];

    expect(title).toBe('Bob 님의 멘션');
    expect(options.body).toBe('스포일러');
    expect(options.actions).toEqual([expect.objectContaining({ action: 'expand', title: '더 보기' })]);
    expect(options.data.url).toBe('/@alice/99');
  });

  it('uses the server title and body for a notification type it does not know', async () => {
    notificationResponse = apiNotification({ type: 'added_to_collection', status: null });

    await runPush(pushData({ notification_type: 'added_to_collection', title: '서버 제목', body: '서버 본문' }));

    const [title, options] = showNotification.mock.calls[0];

    expect(title).toBe('서버 제목');
    expect(options.body).toBe('서버 본문');
  });

  it('falls back to the server text and the notifications column when the API fails', async () => {
    fetch.mockResolvedValue({ ok: false, status: 500 });

    await runPush(pushData({ title: '서버 제목' }));

    const [title, options] = showNotification.mock.calls[0];

    expect(title).toBe('서버 제목');
    expect(options.data.url).toBe('/notifications');
  });

  it('raises the app badge count after showing a push', async () => {
    const setAppBadge = vi.fn(() => Promise.resolve());
    navigator.setAppBadge = setAppBadge;
    cacheState.store.set(BADGE_KEY, '2');

    try {
      await runPush(pushData());
    } finally {
      delete navigator.setAppBadge;
    }

    expect(cacheState.store.get(BADGE_KEY)).toBe('3');
    expect(setAppBadge).toHaveBeenCalledWith(3);
  });

  it('collapses into a group sorted newest first once five notifications are open', async () => {
    const close = vi.fn();
    shownNotifications = [1, 5, 3, 2, 4].map((n) => ({ title: `n${n}`, timestamp: n, tag: `t${n}`, close }));

    await runPush(pushData());

    const [title, options] = showNotification.mock.calls[0];

    expect(title).toBe('6개의 알림');
    expect(options.body).toBe('n5\nn4\nn3\nn2\nn1');
    expect(close).toHaveBeenCalledTimes(5);
  });

  it('replaces the open notification of the same DM room instead of grouping', async () => {
    const close = vi.fn();
    shownNotifications = [1, 2, 3, 4].map((n) => ({ title: `n${n}`, timestamp: n, tag: `t${n}`, close }))
      .concat([{ title: 'old', timestamp: 5, tag: 'dm-7', close }]);
    notificationResponse = apiNotification({ type: 'mention', status: apiStatus({ visibility: 'direct' }) });

    await runPush(pushData({ notification_type: 'mention', dm_room_id: '7' }));

    const [, options] = showNotification.mock.calls[0];

    expect(options.tag).toBe('dm-7');
    expect(close).not.toHaveBeenCalled();
  });
});

describe('buildOptions', () => {
  const dm = apiNotification({
    type: 'mention',
    status: apiStatus({
      visibility: 'direct',
      content: '<p><span class="h-card"><a href="/@me" class="u-url mention">@<span>me</span></a></span> 안녕<br>잘 지내?</p>',
    }),
  });

  it('titles a direct message, strips the recipient handles and opens the room', () => {
    const options = buildOptions(dm, pushData({ notification_type: 'mention', dm_room_id: '7' }));

    expect(options.title).toBe('Bob 님의 메시지');
    expect(options.body).toBe('안녕\n잘 지내?');
    expect(options.data.url).toBe('/messages/7');
    expect(options.tag).toBe('dm-7');
    expect(options.renotify).toBe(true);
    expect(options.actions).toBeUndefined();
  });

  it('opens the message list for a direct message without a room', () => {
    const options = buildOptions(dm, pushData({ notification_type: 'mention' }));

    expect(options.data.url).toBe('/messages');
    expect(options.tag).toBe('10');
    expect(options.renotify).toBeUndefined();
  });

  it('does not offer boost and favourite after expanding a content-warned DM', () => {
    const cwDm = { ...dm, status: { ...dm.status, spoiler_text: 'CW' } };
    const options = buildOptions(cwDm, pushData({ notification_type: 'mention', dm_room_id: '7' }));

    expect(options.actions.map((a) => a.action)).toEqual(['expand']);
    expect(options.data.interactive).toBe(false);
  });

  it('offers boost and favourite on a public mention', () => {
    const options = buildOptions(apiNotification({ type: 'mention' }), pushData({ notification_type: 'mention' }));

    expect(options.actions.map((a) => a.action)).toEqual(['reblog', 'favourite']);
    expect(options.data.interactive).toBe(true);
  });

  it('titles a favourite of a DM and opens its room', () => {
    const fav = apiNotification({ type: 'favourite', status: apiStatus({ visibility: 'direct' }) });
    const options = buildOptions(fav, pushData({ dm_room_id: '7' }));

    expect(options.title).toBe('Bob 님이 내 다이렉트 메시지를 마음에 들어합니다');
    expect(options.data.url).toBe('/messages/7');
    expect(options.tag).toBe('10');
  });

  it('shows an announcement with a status as the post, with the default icon', () => {
    const notification = apiNotification({
      type: 'announcement',
      status: apiStatus({ content: '<p>점검 안내</p>' }),
      announcement: { id: null, content: '<p>점검 안내</p>', published_at: '2026-12-04T00:00:00Z' },
    });
    const options = buildOptions(notification, pushData({ notification_type: 'announcement' }));

    expect(options.title).toBe('공지');
    expect(options.body).toBe('점검 안내');
    expect(options.icon).toBe('/app-icons/192.png');
    expect(options.data.url).toBe('/@alice/99');
    expect(options.actions).toBeUndefined();
  });

  it('shows an admin announcement without a status from its content and opens home', () => {
    const notification = apiNotification({
      type: 'announcement',
      status: null,
      announcement: { id: '3', content: '<p>첫 줄</p><p>둘째 &amp; 줄</p>', published_at: '2026-12-04T00:00:00Z' },
    });
    const options = buildOptions(notification, pushData({ notification_type: 'announcement' }));

    expect(options.body).toBe('첫 줄\n\n둘째 & 줄');
    expect(options.data.url).toBe('/home');
  });
});

describe('buildFallbackOptions', () => {
  it('opens the room and groups by room for a DM push', () => {
    const options = buildFallbackOptions(pushData({ notification_type: 'mention', dm_room_id: '7' }));

    expect(options.data.url).toBe('/messages/7');
    expect(options.tag).toBe('dm-7');
    expect(options.renotify).toBe(true);
  });

  it('opens home for an announcement push', () => {
    const options = buildFallbackOptions(pushData({ notification_type: 'announcement' }));

    expect(options.data.url).toBe('/home');
    expect(options.icon).toBe('/app-icons/192.png');
  });
});

describe('titleFor', () => {
  const base = apiNotification({
    report: { target_account: { acct: 'carol' } },
    event: { target_name: 'example.com' },
    annual_report: { year: '2026' },
  });

  it.each([
    'mention', 'status', 'reblog', 'follow', 'follow_request', 'favourite', 'poll', 'update',
    'quote', 'quoted_update', 'moderation_warning', 'severed_relationships', 'annual_report',
    'announcement', 'admin.sign_up', 'admin.report',
  ])('has a Korean title for %s', (type) => {
    const title = titleFor({ ...base, type }, 'ko');

    expect(title).toEqual(expect.any(String));
    expect(title).not.toMatch(/[{}]/);
    expect(title).toMatch(/[가-힣]/);
  });

  it('falls back to Korean when the locale is unknown', () => {
    expect(titleFor({ ...base, type: 'announcement' }, 'xx')).toBe('공지');
  });

  it('fills the report target', () => {
    expect(titleFor({ ...base, type: 'admin.report' }, 'ko')).toContain('carol');
  });
});

describe('handleNotificationClick', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('closes the notification and opens its url', async () => {
    const openWindow = vi.fn(() => Promise.resolve());
    self.clients = { matchAll: vi.fn(() => Promise.resolve([])), openWindow };
    let pending;
    const event = {
      action: '',
      notification: { close: vi.fn(), data: { url: '/messages/7' } },
      waitUntil: (promise) => {
        pending = promise;
      },
    };

    handleNotificationClick(event);
    await pending;

    expect(event.notification.close).toHaveBeenCalled();
    expect(openWindow).toHaveBeenCalledWith('/messages/7');
  });

  it('carries the receiving account so another account window is not sent there', async () => {
    const openWindow = vi.fn(() => Promise.resolve());
    self.clients = { matchAll: vi.fn(() => Promise.resolve([])), openWindow };
    let pending;
    const event = {
      action: '',
      notification: { close: vi.fn(), data: { url: '/messages/7', account_id: '9' } },
      waitUntil: (promise) => {
        pending = promise;
      },
    };

    handleNotificationClick(event);
    await pending;

    expect(openWindow).toHaveBeenCalledWith('/messages/7?ma_for=9');
  });
});

describe('notification account and unreadable pushes', () => {
  it('puts the receiving account into the notification data', () => {
    const push = pushData({ account_id: '9' });

    expect(buildOptions(apiNotification(), push).data.account_id).toBe('9');
    expect(buildFallbackOptions(push).data.account_id).toBe('9');
  });

  it('still shows a generic Korean notification when the payload cannot be read', async () => {
    const showNotification = vi.fn(() => Promise.resolve());
    self.registration = { showNotification, getNotifications: vi.fn(() => Promise.resolve([])) };
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let pending;

    handlePush({
      data: { json: () => { throw new SyntaxError('bad json'); } },
      waitUntil: (promise) => {
        pending = promise;
      },
    });
    await pending;

    expect(showNotification).toHaveBeenCalledWith('새 알림이 도착했습니다', expect.objectContaining({ data: { url: '/notifications' } }));
    vi.restoreAllMocks();
  });

  it('shows the generic notification when the push has no data', async () => {
    const showNotification = vi.fn(() => Promise.resolve());
    self.registration = { showNotification, getNotifications: vi.fn(() => Promise.resolve([])) };
    let pending;

    handlePush({ data: null, waitUntil: (promise) => { pending = promise; } });
    await pending;

    expect(showNotification).toHaveBeenCalledTimes(1);
  });
});

describe('service worker locales', () => {
  it('ships every kept key in Korean', async () => {
    const path = await import('node:path');
    const { KEEP_KEYS, buildServiceWorkerLocales } = await import('../../../../../config/vite/plugin-sw-locales');
    // eslint-disable-next-line no-undef
    const ko = buildServiceWorkerLocales(path.resolve(__dirname, '../../locales')).ko;

    expect(KEEP_KEYS.filter((key) => !ko[key])).toEqual([]);
  });
});
