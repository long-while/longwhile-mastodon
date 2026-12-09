import {
  buildSubscriptionParams,
  isIOSDevice,
  isPushOptedOut,
  pushAvailability,
  setPushOptedOut,
  urlBase64ToUint8Array,
  usesServerKey,
} from '../web_push';

const KEY =
  'BEm_a0bdPDhf0SOsrnB2-ategf1hHoCnpXgQsFj5JCkcoMrMt2WHoPfEYOYPzOIs9mZE8ZUaD7VA5vouy0kEkr8';

const setUserAgent = (userAgent: string, maxTouchPoints = 5) => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  Object.defineProperty(navigator, 'maxTouchPoints', {
    configurable: true,
    value: maxTouchPoints,
  });
};

const setStandalone = (standalone: boolean) => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: standalone,
  }) as unknown as typeof window.matchMedia;
};

const installPushSupport = () => {
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {},
  });
  Object.defineProperty(window, 'PushManager', {
    configurable: true,
    value: {},
  });
  Object.defineProperty(window, 'PushSubscription', {
    configurable: true,
    value: class {
      getKey() {
        return null;
      }
    },
  });
};

const removePushSupport = () => {
  Reflect.deleteProperty(window, 'PushManager');
  Reflect.deleteProperty(window, 'PushSubscription');
};

afterEach(() => {
  vi.restoreAllMocks();
  removePushSupport();
  localStorage.clear();
});

describe('isIOSDevice', () => {
  it('knows an iPhone and an iPad that calls itself a Mac', () => {
    setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    expect(isIOSDevice()).toBe(true);

    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5);
    expect(isIOSDevice()).toBe(true);

    setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0);
    expect(isIOSDevice()).toBe(false);
  });
});

describe('pushAvailability', () => {
  it('tells an iOS Safari tab to use the web app, even before checking support', () => {
    setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    setStandalone(false);

    expect(pushAvailability()).toBe('ios_tab');
  });

  it('lets the iOS web app subscribe', () => {
    setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)');
    setStandalone(true);
    installPushSupport();
    vi.stubGlobal('Notification', { permission: 'default' });

    expect(pushAvailability()).toBe('available');
  });

  it('reports a browser without PushManager and a denied permission', () => {
    setUserAgent('Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0', 0);
    setStandalone(false);
    expect(pushAvailability()).toBe('unsupported');

    installPushSupport();
    vi.stubGlobal('Notification', { permission: 'denied' });
    expect(pushAvailability()).toBe('denied');
  });
});

describe('the opt-out flag', () => {
  it('is per device and can be cleared', () => {
    expect(isPushOptedOut()).toBe(false);

    setPushOptedOut(true);
    expect(isPushOptedOut()).toBe(true);

    setPushOptedOut(false);
    expect(isPushOptedOut()).toBe(false);
  });

  it('is kept per account so one account turning push off does not mute another', () => {
    setPushOptedOut(true, '7');

    expect(isPushOptedOut('7')).toBe(true);
    expect(isPushOptedOut('8')).toBe(false);
    expect(isPushOptedOut()).toBe(false);

    setPushOptedOut(false, '7');
    expect(isPushOptedOut('7')).toBe(false);
  });

  it('falls back to the old device-wide flag until the account has its own', () => {
    localStorage.setItem('ma_push_opt_out', '1');

    expect(isPushOptedOut('7')).toBe(true);

    setPushOptedOut(false, '7');
    expect(isPushOptedOut('7')).toBe(false);
    expect(isPushOptedOut('8')).toBe(true);
  });
});

describe('subscription helpers', () => {
  const fakeSubscription = (key: Uint8Array | null) =>
    ({
      endpoint: 'https://push.example/1',
      options: { applicationServerKey: key?.buffer ?? null },
      toJSON: () => ({
        endpoint: 'https://push.example/1',
        keys: { auth: 'a', p256dh: 'p' },
      }),
    }) as unknown as PushSubscription;

  it('compares the subscription key with the server key', () => {
    expect(
      usesServerKey(fakeSubscription(urlBase64ToUint8Array(KEY)), KEY),
    ).toBe(true);
    expect(
      usesServerKey(fakeSubscription(new Uint8Array([1, 2, 3])), KEY),
    ).toBe(false);
    expect(usesServerKey(fakeSubscription(null), KEY)).toBe(false);
  });

  it('builds the same payload the web app has always sent', () => {
    expect(
      buildSubscriptionParams(fakeSubscription(null), {
        alerts: { mention: true },
      }),
    ).toEqual({
      subscription: {
        endpoint: 'https://push.example/1',
        keys: { auth: 'a', p256dh: 'p' },
        standard: true,
      },
      data: { alerts: { mention: true } },
    });
    expect(
      buildSubscriptionParams(fakeSubscription(null), null),
    ).not.toHaveProperty('data');
  });
});
