import { pushNotificationsSetting } from 'mastodon/settings';
import { isPushOptedOut, urlBase64ToUint8Array } from 'mastodon/utils/web_push';

import {
  describePushState,
  disablePush,
  enablePush,
  pushToggleLabel,
  readConfig,
  subscriptionData,
} from '../push_toggle';
import type { PushStateInput } from '../push_toggle';

const KEY =
  'BEm_a0bdPDhf0SOsrnB2-ategf1hHoCnpXgQsFj5JCkcoMrMt2WHoPfEYOYPzOIs9mZE8ZUaD7VA5vouy0kEkr8';
const ENDPOINT = 'https://push.example/abc';

const NO_SUBSCRIPTION = {
  subscriptionId: null as string | null,
  serverAlerts: null as Record<string, boolean> | null,
  serverPolicy: 'all',
  defaultOnAlerts: ['announcement'],
};

const subscription = (endpoint = ENDPOINT, key = urlBase64ToUint8Array(KEY)) =>
  ({
    endpoint,
    options: { applicationServerKey: key.buffer },
  }) as unknown as PushSubscription;

const input = (overrides: Partial<PushStateInput> = {}): PushStateInput => ({
  availability: 'available',
  vapidKey: KEY,
  hasRegistration: true,
  subscription: subscription(),
  serverEndpoint: ENDPOINT,
  optedOut: false,
  ...overrides,
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('describePushState', () => {
  it('is ON only when this browser subscription is the one the server knows', () => {
    expect(describePushState(input())).toEqual({
      checked: true,
      disabled: false,
      status: 'on',
    });
    expect(
      describePushState(input({ serverEndpoint: 'https://push.example/other' }))
        .checked,
    ).toBe(false);
    expect(describePushState(input({ subscription: null }))).toEqual({
      checked: false,
      disabled: false,
      status: 'off',
    });
  });

  it('is OFF when the subscription was made with an old server key', () => {
    expect(
      describePushState(
        input({ subscription: subscription(ENDPOINT, new Uint8Array([9])) }),
      ).status,
    ).toBe('off');
  });

  it('is OFF after the user turned it off on this device', () => {
    expect(describePushState(input({ optedOut: true })).checked).toBe(false);
  });

  it('disables the switch with a reason when push cannot work here', () => {
    expect(describePushState(input({ availability: 'ios_tab' }))).toEqual({
      checked: false,
      disabled: true,
      status: 'ios_tab',
    });
    expect(
      describePushState(input({ availability: 'unsupported' })).status,
    ).toBe('unsupported');
    expect(describePushState(input({ availability: 'denied' })).status).toBe(
      'denied',
    );
    expect(describePushState(input({ vapidKey: null })).status).toBe('no_key');
    expect(describePushState(input({ hasRegistration: false })).status).toBe(
      'no_worker',
    );
  });
});

describe('pushToggleLabel', () => {
  it('says web app when opened from the home screen', () => {
    expect(pushToggleLabel(true)).toBe('webapp');
    expect(pushToggleLabel(false)).toBe('desktop');
  });
});

describe('readConfig', () => {
  it('reads what the server rendered', () => {
    const root = document.createElement('div');
    root.dataset.vapidKey = KEY;
    root.dataset.accountId = '7';
    root.dataset.alertTypes = '["mention","follow"]';
    root.dataset.messages = '{"on":"켜짐"}';
    root.dataset.subscriptionId = '12';
    root.dataset.serverAlerts = '{"mention":true}';
    root.dataset.defaultOnAlerts = '["announcement"]';

    expect(readConfig(root)).toEqual({
      vapidKey: KEY,
      serverEndpoint: null,
      accountId: '7',
      alertTypes: ['mention', 'follow'],
      messages: { on: '켜짐' },
      subscriptionId: '12',
      serverAlerts: { mention: true },
      serverPolicy: 'all',
      defaultOnAlerts: ['announcement'],
    });
  });
});

describe('subscriptionData', () => {
  it('turns every kind on when this device has no saved choice', () => {
    expect(
      subscriptionData({ accountId: '7', alertTypes: ['mention', 'follow'] }),
    ).toEqual({
      policy: 'all',
      alerts: { mention: true, follow: true },
    });
  });

  it('keeps the per-kind choice the web app saved on this device', () => {
    pushNotificationsSetting.set('7', {
      alerts: { mention: true, follow: false },
    });

    expect(
      subscriptionData({ accountId: '7', alertTypes: ['mention', 'follow'] }),
    ).toEqual({
      policy: 'all',
      alerts: { mention: true, follow: false },
    });
  });
});

describe('enablePush', () => {
  const config = () => ({
    vapidKey: KEY,
    serverEndpoint: null as string | null,
    accountId: '7',
    alertTypes: ['mention'],
    messages: {},
    ...NO_SUBSCRIPTION,
  });

  it('stays OFF and reports it when the user refuses the permission', async () => {
    vi.stubGlobal('Notification', { permission: 'denied' });

    await expect(
      enablePush(config(), Promise.resolve('denied')),
    ).resolves.toEqual({
      checked: false,
      disabled: true,
      status: 'denied',
    });
  });

  it('subscribes, tells the server and clears the opt-out flag', async () => {
    localStorage.setItem('ma_push_opt_out', '1');
    localStorage.setItem('ma_push_opt_out:7', '1');
    vi.stubGlobal('Notification', { permission: 'granted' });
    const created = {
      endpoint: ENDPOINT,
      options: { applicationServerKey: urlBase64ToUint8Array(KEY).buffer },
      toJSON: () => ({ endpoint: ENDPOINT, keys: { auth: 'a', p256dh: 'p' } }),
    };
    const subscribe = vi.fn().mockResolvedValue(created);
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn().mockResolvedValue({
          pushManager: {
            getSubscription: vi.fn().mockResolvedValue(null),
            subscribe,
          },
        }),
      },
    });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({ id: 12, alerts: { mention: true }, policy: 'all' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const current = config();
    const state = await enablePush(current, Promise.resolve('granted'));

    expect(subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true }),
    );
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/web/push_subscriptions');
    expect(JSON.parse(init.body as string)).toEqual({
      subscription: {
        endpoint: ENDPOINT,
        keys: { auth: 'a', p256dh: 'p' },
        standard: true,
      },
      data: { policy: 'all', alerts: { mention: true } },
    });
    expect(isPushOptedOut('7')).toBe(false);
    expect(current.serverEndpoint).toBe(ENDPOINT);
    expect(current.subscriptionId).toBe('12');
    expect(current.serverAlerts).toEqual({ mention: true });
    expect(state).toEqual({ checked: true, disabled: false, status: 'on' });
  });
});

describe('disablePush', () => {
  it('deletes only this session record, keeps the shared browser subscription and remembers the choice per account', async () => {
    const unsubscribe = vi.fn().mockResolvedValue(true);
    const registration = {
      pushManager: {
        getSubscription: vi.fn().mockResolvedValue({ unsubscribe }),
      },
    };
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { getRegistration: vi.fn().mockResolvedValue(registration) },
    });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);

    const config = {
      vapidKey: KEY,
      serverEndpoint: ENDPOINT,
      accountId: '7',
      alertTypes: [],
      messages: {},
      ...NO_SUBSCRIPTION,
    };
    const state = await disablePush(config);

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/web/push_subscriptions/current',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(localStorage.getItem('ma_push_opt_out:7')).toBe('1');
    expect(isPushOptedOut('7')).toBe(true);
    expect(isPushOptedOut('8')).toBe(false);
    expect(config.serverEndpoint).toBeNull();
    expect(state).toEqual({ checked: false, disabled: false, status: 'off' });
  });

  it('keeps the browser subscription when the server refuses', async () => {
    const unsubscribe = vi.fn();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        getRegistration: vi.fn().mockResolvedValue({
          pushManager: {
            getSubscription: () => Promise.resolve({ unsubscribe }),
          },
        }),
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 422 }),
    );

    await expect(
      disablePush({
        vapidKey: KEY,
        serverEndpoint: ENDPOINT,
        accountId: '7',
        alertTypes: [],
        messages: {},
        ...NO_SUBSCRIPTION,
      }),
    ).rejects.toThrow('422');
    expect(unsubscribe).not.toHaveBeenCalled();
    expect(isPushOptedOut('7')).toBe(false);
  });
});
