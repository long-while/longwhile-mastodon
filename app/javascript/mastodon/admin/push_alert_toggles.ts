import { pushNotificationsSetting } from 'mastodon/settings';

import { sameOriginRequest } from './same_origin_request';

export type Alerts = Record<string, boolean>;

export interface AlertConfig {
  subscriptionId: string | null;
  serverAlerts: Alerts | null;
  serverPolicy: string;
  defaultOnAlerts: string[];
  alertTypes: string[];
  accountId: string | null;
}

export const alertEnabled = (
  alerts: Alerts | null,
  type: string,
  defaultOn: string[],
): boolean => {
  if (alerts && type in alerts) return alerts[type] === true;

  return defaultOn.includes(type);
};

export interface AlertTogglesState {
  disabled: boolean;
  values: Alerts;
}

export const describeAlertToggles = (
  pushOn: boolean,
  config: Pick<
    AlertConfig,
    'subscriptionId' | 'serverAlerts' | 'defaultOnAlerts'
  >,
  types: string[],
): AlertTogglesState => {
  const usable = pushOn && !!config.subscriptionId && !!config.serverAlerts;

  return {
    disabled: !usable,
    values: Object.fromEntries(
      types.map((type) => [
        type,
        usable &&
          alertEnabled(config.serverAlerts, type, config.defaultOnAlerts),
      ]),
    ),
  };
};

export const nextAlerts = (
  config: Pick<AlertConfig, 'serverAlerts' | 'defaultOnAlerts' | 'alertTypes'>,
  type: string,
  value: boolean,
): Alerts => {
  const types = new Set([
    ...config.alertTypes,
    ...Object.keys(config.serverAlerts ?? {}),
  ]);
  const alerts = Object.fromEntries(
    [...types].map((t) => [
      t,
      alertEnabled(config.serverAlerts, t, config.defaultOnAlerts),
    ]),
  );

  return { ...alerts, [type]: value };
};

export const saveAlert = async (
  config: AlertConfig,
  type: string,
  value: boolean,
): Promise<Alerts> => {
  if (!config.subscriptionId) throw new Error('No push subscription');

  const response = await sameOriginRequest(
    'PUT',
    `/api/web/push_subscriptions/${config.subscriptionId}`,
    {
      data: {
        policy: config.serverPolicy,
        alerts: nextAlerts(config, type, value),
      },
    },
  );
  const saved = (await response.json()) as { alerts?: Alerts };
  const alerts = saved.alerts ?? {};

  config.serverAlerts = alerts;
  if (config.accountId)
    pushNotificationsSetting.set(config.accountId, { alerts });

  return alerts;
};

const inputsOf = (container: HTMLElement) =>
  Array.from(
    container.querySelectorAll<HTMLInputElement>('input[data-alert-type]'),
  );

export const setupAlertToggles = (
  container: HTMLElement,
  config: AlertConfig,
  onError: () => void,
) => {
  const inputs = inputsOf(container);
  const types = inputs.map((input) => input.dataset.alertType ?? '');
  let pushOn = false;

  const update = (on: boolean = pushOn) => {
    pushOn = on;
    const state = describeAlertToggles(pushOn, config, types);

    container.classList.toggle('lw-push-alerts--disabled', state.disabled);
    inputs.forEach((input) => {
      input.disabled = state.disabled;
      input.checked = state.values[input.dataset.alertType ?? ''] ?? false;
    });
  };

  inputs.forEach((input) => {
    input.addEventListener('change', () => {
      const type = input.dataset.alertType ?? '';
      input.disabled = true;

      saveAlert(config, type, input.checked)
        .catch((error: unknown) => {
          console.error('Push alert toggle failed', { type, error });
          onError();
        })
        .finally(() => {
          update();
        });
    });
  });

  return { update };
};
