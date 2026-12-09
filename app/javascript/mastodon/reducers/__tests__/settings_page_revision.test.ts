import { fromJS } from 'immutable';

import { STORE_HYDRATE } from 'mastodon/actions/store';

import settings from '../settings';

describe('settings reducer', () => {
  it('keeps the revision the settings page wrote, so it goes back with the next save', () => {
    const state = (
      settings as (s: unknown, a: unknown) => { toJS: () => object }
    )(undefined, {
      type: STORE_HYDRATE,
      state: fromJS({
        settings: { notifications: { settingsPageRevision: 3 } },
      }),
    });

    const saved = state.toJS();

    expect(saved).toMatchObject({
      notifications: { settingsPageRevision: 3, showUnread: true },
    });
  });
});
