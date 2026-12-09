import { fromJS } from 'immutable';

import { classifyPushError, CLEAR_SUBSCRIPTION, SET_PUSH_ERROR, SET_SUBSCRIPTION } from 'mastodon/actions/push_notifications';
import { STORE_HYDRATE } from 'mastodon/actions/store';

import reducer, { PUSH_ALERT_TYPES } from '../push_notifications';

const hydrate = (pushSubscription) => ({
  type: STORE_HYDRATE,
  state: fromJS({ push_subscription: pushSubscription }),
});

describe('push_notifications reducer', () => {
  it('starts with every alert on, including quotes, moderation warnings and announcements', () => {
    const alerts = reducer(undefined, { type: '@@INIT' }).get('alerts').toJS();

    expect(Object.keys(alerts).sort()).toEqual([...PUSH_ALERT_TYPES].sort());
    expect(Object.values(alerts).every(Boolean)).toBe(true);
    expect(alerts).toMatchObject({ quote: true, quoted_update: true, moderation_warning: true, announcement: true });
  });

  it('shows what the server stored, treating a missing announcement key as on', () => {
    const state = reducer(undefined, hydrate({
      id: 1,
      endpoint: 'https://push.test/1',
      alerts: { mention: true, follow: false },
    }));

    expect(state.getIn(['alerts', 'follow'])).toBe(false);
    expect(state.getIn(['alerts', 'mention'])).toBe(true);
    expect(state.getIn(['alerts', 'announcement'])).toBe(true);
    expect(state.getIn(['alerts', 'quote'])).toBeUndefined();
  });

  it('keeps an announcement alert the user turned off', () => {
    const state = reducer(undefined, {
      type: SET_SUBSCRIPTION,
      subscription: { id: 1, endpoint: 'e', alerts: { announcement: false } },
    });

    expect(state.getIn(['alerts', 'announcement'])).toBe(false);
  });

  it('remembers why subscribing failed until a subscription succeeds', () => {
    let state = reducer(undefined, { type: CLEAR_SUBSCRIPTION });
    state = reducer(state, { type: SET_PUSH_ERROR, error: 'server' });

    expect(state.get('error')).toBe('server');

    state = reducer(state, { type: SET_SUBSCRIPTION, subscription: { id: 1, endpoint: 'e', alerts: {} } });

    expect(state.get('error')).toBeNull();
  });
});

describe('classifyPushError', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('tells denied permission, missing support and server failures apart', () => {
    vi.stubGlobal('Notification', { permission: 'granted' });

    expect(classifyPushError(Object.assign(new Error('x'), { name: 'NotAllowedError' }))).toBe('denied');
    expect(classifyPushError(Object.assign(new Error('x'), { name: 'NotSupportedError' }))).toBe('unsupported');
    expect(classifyPushError({ isAxiosError: true, response: { status: 500 } })).toBe('server');
    expect(classifyPushError(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe('failed');
    expect(classifyPushError(undefined)).toBe('failed');
  });

  it('reports denied whenever the permission is denied', () => {
    vi.stubGlobal('Notification', { permission: 'denied' });

    expect(classifyPushError(new Error('anything'))).toBe('denied');
  });
});
