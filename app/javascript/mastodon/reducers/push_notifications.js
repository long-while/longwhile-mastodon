import { Map as ImmutableMap } from 'immutable';

import { SET_BROWSER_SUPPORT, SET_SUBSCRIPTION, CLEAR_SUBSCRIPTION, SET_ALERTS, SET_PUSH_ERROR } from '../actions/push_notifications';
import { STORE_HYDRATE } from '../actions/store';

export const PUSH_ALERT_TYPES = [
  'follow',
  'follow_request',
  'favourite',
  'reblog',
  'mention',
  'poll',
  'status',
  'update',
  'quote',
  'quoted_update',
  'moderation_warning',
  'announcement',
  'admin.sign_up',
  'admin.report',
];

const DEFAULT_ON_WHEN_MISSING = ['announcement'];

const defaultAlerts = ImmutableMap(PUSH_ALERT_TYPES.map((type) => [type, true]));

const initialState = ImmutableMap({
  subscription: null,
  alerts: defaultAlerts,
  isSubscribed: false,
  browserSupport: false,
  error: null,
});

const withMissingDefaults = (alerts) =>
  DEFAULT_ON_WHEN_MISSING.reduce(
    (result, type) => (result.has(type) ? result : result.set(type, true)),
    alerts,
  );

export default function push_subscriptions(state = initialState, action) {
  switch(action.type) {
  case STORE_HYDRATE: {
    const push_subscription = action.state.get('push_subscription');

    if (push_subscription) {
      const alerts = push_subscription.get('alerts');

      return state
        .set('subscription', ImmutableMap({
          id: push_subscription.get('id'),
          endpoint: push_subscription.get('endpoint'),
        }))
        .set('alerts', alerts ? withMissingDefaults(alerts) : defaultAlerts)
        .set('isSubscribed', true);
    }

    return state;
  }
  case SET_SUBSCRIPTION:
    return state
      .set('subscription', ImmutableMap({
        id: action.subscription.id,
        endpoint: action.subscription.endpoint,
      }))
      .set('alerts', withMissingDefaults(ImmutableMap(action.subscription.alerts)))
      .set('isSubscribed', true)
      .set('error', null);
  case SET_BROWSER_SUPPORT:
    return state.set('browserSupport', action.value);
  case CLEAR_SUBSCRIPTION:
    return initialState.set('browserSupport', state.get('browserSupport'));
  case SET_PUSH_ERROR:
    return state.set('error', action.error);
  case SET_ALERTS:
    return state.setIn(action.path, action.value);
  default:
    return state;
  }
}
