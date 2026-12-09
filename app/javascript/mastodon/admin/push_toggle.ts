import { pushNotificationsSetting } from 'mastodon/settings';
import { isStandaloneDisplay } from 'mastodon/utils/display_mode';
import type {
  PushAvailability,
  PushSubscriptionData,
} from 'mastodon/utils/web_push';
import {
  buildSubscriptionParams,
  pushAvailability,
  setPushOptedOut,
  isPushOptedOut,
  subscribeBrowser,
  unsubscribeBrowser,
  usesServerKey,
} from 'mastodon/utils/web_push';

import type { AlertConfig, Alerts } from './push_alert_toggles';
import { setupAlertToggles } from './push_alert_toggles';
import { sameOriginRequest } from './same_origin_request';

export type PushStatusKey =
  | 'checking'
  | 'on'
  | 'off'
  | 'working'
  | 'unsupported'
  | 'ios_tab'
  | 'denied'
  | 'no_worker'
  | 'no_key'
  | 'failed';

export interface PushToggleState {
  checked: boolean;
  disabled: boolean;
  status: PushStatusKey;
}

export interface PushStateInput {
  availability: PushAvailability;
  vapidKey: string | null;
  hasRegistration: boolean;
  subscription: PushSubscription | null;
  serverEndpoint: string | null;
  optedOut: boolean;
}

const blocked = (status: PushStatusKey): PushToggleState => ({
  checked: false,
  disabled: true,
  status,
});

export const describePushState = (input: PushStateInput): PushToggleState => {
  if (input.availability !== 'available') return blocked(input.availability);
  if (!input.vapidKey) return blocked('no_key');
  if (!input.hasRegistration) return blocked('no_worker');

  const { subscription } = input;
  const on =
    !input.optedOut &&
    !!subscription &&
    subscription.endpoint === input.serverEndpoint &&
    usesServerKey(subscription, input.vapidKey);

  return { checked: on, disabled: false, status: on ? 'on' : 'off' };
};

export const pushToggleLabel = (standalone: boolean): 'webapp' | 'desktop' =>
  standalone ? 'webapp' : 'desktop';

interface PushToggleConfig extends AlertConfig {
  vapidKey: string | null;
  serverEndpoint: string | null;
  messages: Partial<Record<PushStatusKey, string>>;
}

const parseJSON = <T>(raw: string | undefined, fallback: T): T => {
  if (!raw) return fallback;

  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

export const readConfig = (root: HTMLElement): PushToggleConfig => ({
  vapidKey: root.dataset.vapidKey ?? null,
  serverEndpoint: root.dataset.serverEndpoint ?? null,
  accountId: root.dataset.accountId ?? null,
  alertTypes: parseJSON<string[]>(root.dataset.alertTypes, []),
  subscriptionId: root.dataset.subscriptionId ?? null,
  serverAlerts: parseJSON<Alerts | null>(root.dataset.serverAlerts, null),
  serverPolicy: root.dataset.serverPolicy ?? 'all',
  defaultOnAlerts: parseJSON<string[]>(root.dataset.defaultOnAlerts, []),
  messages: parseJSON<PushToggleConfig['messages']>(root.dataset.messages, {}),
});

export const subscriptionData = (
  config: Pick<PushToggleConfig, 'accountId' | 'alertTypes'>,
): PushSubscriptionData => {
  const stored = config.accountId
    ? (pushNotificationsSetting.get(
        config.accountId,
      ) as PushSubscriptionData | null)
    : null;

  if (stored?.alerts) return { policy: 'all', ...stored };

  return {
    policy: 'all',
    alerts: Object.fromEntries(config.alertTypes.map((type) => [type, true])),
  };
};

const requestPermission = (): Promise<NotificationPermission> =>
  Notification.permission === 'granted'
    ? Promise.resolve('granted')
    : Notification.requestPermission();

const getRegistration = () =>
  'serviceWorker' in navigator
    ? navigator.serviceWorker.getRegistration('/').then((r) => r ?? null)
    : Promise.resolve(null);

export const enablePush = async (
  config: PushToggleConfig,
  permission: Promise<NotificationPermission>,
): Promise<PushToggleState> => {
  if ((await permission) !== 'granted') {
    return Notification.permission === 'denied'
      ? blocked('denied')
      : { checked: false, disabled: false, status: 'off' };
  }

  const registration = await getRegistration();
  if (!registration || !config.vapidKey)
    return blocked(registration ? 'no_key' : 'no_worker');

  const existing = await registration.pushManager.getSubscription();
  if (existing && !usesServerKey(existing, config.vapidKey))
    await unsubscribeBrowser(registration);

  const subscription =
    existing && usesServerKey(existing, config.vapidKey)
      ? existing
      : await subscribeBrowser(registration, config.vapidKey);

  const response = await sameOriginRequest(
    'POST',
    '/api/web/push_subscriptions',
    buildSubscriptionParams(subscription, subscriptionData(config)),
  );
  const saved = (await response.json()) as {
    id?: string | number;
    alerts?: Alerts;
    policy?: string;
  };

  if (config.accountId && saved.alerts)
    pushNotificationsSetting.set(config.accountId, { alerts: saved.alerts });
  config.subscriptionId = saved.id === undefined ? null : String(saved.id);
  config.serverAlerts = saved.alerts ?? null;
  config.serverPolicy = saved.policy ?? 'all';
  setPushOptedOut(false);
  config.serverEndpoint = subscription.endpoint;

  return { checked: true, disabled: false, status: 'on' };
};

export const disablePush = async (
  config: PushToggleConfig,
): Promise<PushToggleState> => {
  await sameOriginRequest('DELETE', '/api/web/push_subscriptions/current');

  const registration = await getRegistration();
  if (registration) await unsubscribeBrowser(registration);

  setPushOptedOut(true);
  config.serverEndpoint = null;
  config.subscriptionId = null;
  config.serverAlerts = null;

  return { checked: false, disabled: false, status: 'off' };
};

interface PushToggleView {
  input: HTMLInputElement;
  status: HTMLElement | null;
  onPushState: (on: boolean) => void;
}

const render = (
  view: PushToggleView,
  config: PushToggleConfig,
  state: PushToggleState,
) => {
  view.input.checked = state.checked;
  view.input.disabled = state.disabled;
  if (view.status)
    view.status.textContent = config.messages[state.status] ?? '';
  view.onPushState(state.checked && state.status !== 'working');
};

const showLabel = (root: HTMLElement) => {
  const which = pushToggleLabel(isStandaloneDisplay());

  root
    .querySelectorAll<HTMLElement>('[class*="lw-push-toggle__label--"]')
    .forEach((label) => {
      label.hidden = !label.classList.contains(
        `lw-push-toggle__label--${which}`,
      );
    });
};

const initialState = async (
  config: PushToggleConfig,
): Promise<PushToggleState> => {
  const availability = pushAvailability();
  if (availability !== 'available')
    return describePushState({
      availability,
      vapidKey: config.vapidKey,
      hasRegistration: false,
      subscription: null,
      serverEndpoint: null,
      optedOut: false,
    });

  const registration = await getRegistration();
  const subscription = registration
    ? await registration.pushManager.getSubscription()
    : null;

  return describePushState({
    availability,
    vapidKey: config.vapidKey,
    hasRegistration: !!registration,
    subscription,
    serverEndpoint: config.serverEndpoint,
    optedOut: isPushOptedOut(),
  });
};

const handleChange = (view: PushToggleView, config: PushToggleConfig) => {
  const wantOn = view.input.checked;
  const permission = wantOn ? requestPermission() : null;

  render(view, config, {
    checked: wantOn,
    disabled: true,
    status: 'working',
  });

  const work = permission
    ? enablePush(config, permission)
    : disablePush(config);

  work
    .then((state) => {
      render(view, config, state);
    })
    .catch((error: unknown) => {
      console.error('Push toggle failed', { wantOn, error });
      render(view, config, {
        checked: !wantOn,
        disabled: false,
        status: 'failed',
      });
    });
};

export const setupPushToggle = async (root: HTMLElement): Promise<void> => {
  const input = root.querySelector<HTMLInputElement>(
    '.lw-push-toggle input[type="checkbox"]',
  );
  const status = root.querySelector<HTMLElement>(
    '.lw-push-toggle [role="status"]',
  );
  if (!input) return;

  const config = readConfig(root);
  showLabel(root);

  const alertsContainer = root.querySelector<HTMLElement>('.lw-push-alerts');
  const alerts = alertsContainer
    ? setupAlertToggles(alertsContainer, config, () => {
        if (status) status.textContent = config.messages.failed ?? '';
      })
    : null;
  const view: PushToggleView = {
    input,
    status,
    onPushState: (on) => {
      alerts?.update(on);
    },
  };

  try {
    render(view, config, await initialState(config));
  } catch (error) {
    console.error('Push toggle could not read the subscription', error);
    render(view, config, {
      checked: false,
      disabled: false,
      status: 'failed',
    });
  }

  input.addEventListener('change', () => {
    handleChange(view, config);
  });
};
