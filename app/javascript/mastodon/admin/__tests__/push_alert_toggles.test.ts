import { pushNotificationsSetting } from 'mastodon/settings';

import type { AlertConfig } from '../push_alert_toggles';
import {
  alertEnabled,
  describeAlertToggles,
  nextAlerts,
  saveAlert,
  setupAlertToggles,
} from '../push_alert_toggles';

const config = (overrides: Partial<AlertConfig> = {}): AlertConfig => ({
  subscriptionId: '12',
  serverAlerts: { mention: true, follow: false },
  serverPolicy: 'all',
  defaultOnAlerts: ['announcement'],
  alertTypes: ['mention', 'follow', 'announcement'],
  accountId: '7',
  ...overrides,
});

const okResponse = (body: unknown) => ({
  ok: true,
  json: () => Promise.resolve(body),
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  document.body.innerHTML = '';
});

describe('alertEnabled', () => {
  it('reads the server value, and treats a missing announcement key as ON', () => {
    expect(alertEnabled({ mention: true }, 'mention', ['announcement'])).toBe(
      true,
    );
    expect(alertEnabled({ mention: false }, 'mention', ['announcement'])).toBe(
      false,
    );
    expect(alertEnabled({}, 'follow', ['announcement'])).toBe(false);
    expect(alertEnabled({}, 'announcement', ['announcement'])).toBe(true);
    expect(
      alertEnabled({ announcement: false }, 'announcement', ['announcement']),
    ).toBe(false);
  });
});

describe('describeAlertToggles', () => {
  const types = ['mention', 'follow', 'announcement'];

  it('shows the server values while this device is subscribed', () => {
    expect(describeAlertToggles(true, config(), types)).toEqual({
      disabled: false,
      values: { mention: true, follow: false, announcement: true },
    });
  });

  it('is disabled and empty without a subscription', () => {
    expect(describeAlertToggles(false, config(), types)).toEqual({
      disabled: true,
      values: { mention: false, follow: false, announcement: false },
    });
    expect(
      describeAlertToggles(
        true,
        config({ subscriptionId: null, serverAlerts: null }),
        types,
      ).disabled,
    ).toBe(true);
  });
});

describe('nextAlerts', () => {
  it('changes only the tapped kind and spells out the rest', () => {
    expect(nextAlerts(config(), 'follow', true)).toEqual({
      mention: true,
      follow: true,
      announcement: true,
    });
  });
});

describe('saveAlert', () => {
  it('sends the whole alerts map to this subscription and mirrors the answer on the device', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      okResponse({
        alerts: { mention: false, follow: false, announcement: true },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const current = config();

    await saveAlert(current, 'mention', false);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/web/push_subscriptions/12');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body as string)).toEqual({
      data: {
        policy: 'all',
        alerts: { mention: false, follow: false, announcement: true },
      },
    });
    expect(current.serverAlerts).toEqual({
      mention: false,
      follow: false,
      announcement: true,
    });
    expect(pushNotificationsSetting.get('7')).toEqual({
      alerts: { mention: false, follow: false, announcement: true },
    });
  });
});

const must = <T>(value: T | null): T => {
  if (value === null) throw new Error('missing element');
  return value;
};

describe('setupAlertToggles', () => {
  const render = () => {
    document.body.innerHTML = `
      <div class="lw-push-alerts">
        <input type="checkbox" data-alert-type="mention" />
        <input type="checkbox" data-alert-type="announcement" />
      </div>`;
    return must(document.querySelector<HTMLElement>('.lw-push-alerts'));
  };
  const input = (type: string) =>
    must(
      document.querySelector<HTMLInputElement>(
        `input[data-alert-type="${type}"]`,
      ),
    );

  it('greys the switches out while push is off', () => {
    const container = render();
    const toggles = setupAlertToggles(container, config(), vi.fn());

    toggles.update(false);

    expect(input('mention').disabled).toBe(true);
    expect(container.classList.contains('lw-push-alerts--disabled')).toBe(true);

    toggles.update(true);

    expect(input('mention').disabled).toBe(false);
    expect(input('mention').checked).toBe(true);
    expect(input('announcement').checked).toBe(true);
  });

  it('puts the switch back and reports when the server refuses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 500 }),
    );
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onError = vi.fn();
    const toggles = setupAlertToggles(render(), config(), onError);
    toggles.update(true);

    input('mention').checked = false;
    input('mention').dispatchEvent(new Event('change'));
    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalled();
    });

    expect(input('mention').checked).toBe(true);
    expect(input('mention').disabled).toBe(false);
  });
});
