import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { urlBase64ToUint8Array } from '../../utils/web_push';

const KEY =
  'BEm_a0bdPDhf0SOsrnB2-ategf1hHoCnpXgQsFj5JCkcoMrMt2WHoPfEYOYPzOIs9mZE8ZUaD7VA5vouy0kEkr8';
const ENDPOINT = 'https://push.example/abc';

const post = vi.fn();

vi.mock('../../api', () => ({
  default: () => ({ post }),
}));

vi.mock('../../initial_state', () => ({ me: '8' }));

const browserSubscription = (unsubscribe: () => Promise<boolean>) => {
  class FakePushSubscription {
    endpoint = ENDPOINT;
    options = { applicationServerKey: urlBase64ToUint8Array(KEY).buffer };
    unsubscribe = unsubscribe;
    toJSON = () => ({ endpoint: ENDPOINT, keys: { auth: 'a', p256dh: 'p' } });
    getKey() {
      return null;
    }
  }

  return new FakePushSubscription();
};

describe('register when another account already owns the browser subscription', () => {
  beforeEach(() => {
    document.head.innerHTML = `<meta name="applicationServerKey" content="${KEY}">`;
    post.mockReset();
    post.mockResolvedValue({ data: { id: '3', alerts: { mention: true } } });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('registers the same subscription for this session instead of unsubscribing the browser', async () => {
    const unsubscribe = vi.fn(() => Promise.resolve(true));
    const subscription = browserSubscription(unsubscribe);
    const registration = {
      pushManager: {
        getSubscription: vi.fn(() => Promise.resolve(subscription)),
        subscribe: vi.fn(),
      },
    };

    vi.stubGlobal('PushManager', vi.fn());
    vi.stubGlobal(
      'PushSubscription',
      Object.assign(
        function PushSubscription() {
          return undefined;
        },
        { prototype: { getKey: () => null } },
      ),
    );
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { ready: Promise.resolve(registration) },
    });

    vi.resetModules();
    const { register } = await import('../push_notifications/registerer');
    const dispatch = vi.fn();
    const getState = () => ({ getIn: () => undefined });

    register()(dispatch, getState);
    await vi.waitFor(() => {
      expect(post).toHaveBeenCalledTimes(1);
    });

    expect(unsubscribe).not.toHaveBeenCalled();
    expect(registration.pushManager.subscribe).not.toHaveBeenCalled();
    const [url, params] = post.mock.calls[0] as [
      string,
      { subscription: { endpoint: string } },
    ];
    expect(url).toBe('/api/web/push_subscriptions');
    expect(params.subscription.endpoint).toBe(ENDPOINT);
  });
});
