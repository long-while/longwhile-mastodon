import { fromJS, Map as ImmutableMap } from 'immutable';

import { apiDismissPendingMention } from 'mastodon/api/pending_mentions';

import {
  performPendingMentionDismissal,
  requestPendingMentionDismissal,
} from '../pending_mentions';

vi.mock('mastodon/api/pending_mentions', () => ({
  apiDismissPendingMention: vi.fn(() =>
    Promise.resolve({ status_id: '1', queue_dismissed: true }),
  ),
  apiRestorePendingMention: vi.fn(),
}));

const status = (favourited: boolean) =>
  fromJS({ id: '1', favourited }) as unknown as Parameters<
    typeof requestPendingMentionDismissal
  >[0]['status'];

const run = async (favourited: boolean, remembered: string | null = null) => {
  const actions: { type?: string }[] = [];
  const getState = () =>
    ({
      settings: fromJS({ pendingMentions: { dismissAction: remembered } }),
      meta: ImmutableMap(),
    }) as never;
  const dispatch = (action: unknown): unknown => {
    if (typeof action === 'function') {
      return (action as (d: unknown, g: unknown, e: unknown) => unknown)(
        dispatch,
        getState,
        undefined,
      );
    }
    actions.push(action as { type?: string });
    return action;
  };

  await requestPendingMentionDismissal({ status: status(favourited) })(
    dispatch as never,
    getState,
    undefined,
  );
  await new Promise((resolve) => setTimeout(resolve, 0));

  return actions.map((action) => action.type ?? '');
};

describe('requestPendingMentionDismissal', () => {
  it('asks first when the mention is not favourited', async () => {
    const types = await run(false);

    expect(types).toContain('MODAL_OPEN');
    expect(types).not.toContain('pendingMentions/dismiss/pending');
  });

  it('removes an already favourited mention without asking, and offers undo', async () => {
    const types = await run(true);

    expect(types).not.toContain('MODAL_OPEN');
    expect(types).toContain('pendingMentions/dismiss/pending');
    expect(types).not.toContain('FAVOURITE_REQUEST');
    expect(types).toContain('alerts/show');
  });

  it('uses the remembered choice without asking', async () => {
    const types = await run(false, 'plain');

    expect(types).not.toContain('MODAL_OPEN');
    expect(types).toContain('pendingMentions/dismiss/pending');
  });
});

describe('performPendingMentionDismissal', () => {
  it('neither favourites nor remembers the choice when the dismissal fails', async () => {
    vi.mocked(apiDismissPendingMention).mockRejectedValueOnce(
      new Error('network'),
    );
    const actions: { type?: string; payload?: unknown }[] = [];
    const getState = () =>
      ({ settings: fromJS({}), meta: ImmutableMap() }) as never;
    const dispatch = (action: unknown): unknown => {
      if (typeof action === 'function') {
        return (action as (d: unknown, g: unknown, e: unknown) => unknown)(
          dispatch,
          getState,
          undefined,
        );
      }
      actions.push(action as { type?: string; payload?: unknown });
      return action;
    };

    await performPendingMentionDismissal({
      status: status(false),
      action: 'favourite',
      remember: true,
    })(dispatch as never, getState, undefined);

    const types = actions.map((action) => action.type ?? '');
    expect(types).toContain('pendingMentions/dismiss/rejected');
    expect(types).not.toContain('FAVOURITE_REQUEST');
    expect(types).not.toContain('SETTING_CHANGE');
  });

  it('shows one readable toast and suppresses the generic one when the dismissal fails', async () => {
    vi.mocked(apiDismissPendingMention).mockRejectedValueOnce(
      new Error('network'),
    );
    const actions: { type?: string; payload?: unknown }[] = [];
    const getState = () =>
      ({ settings: fromJS({}), meta: ImmutableMap() }) as never;
    const dispatch = (action: unknown): unknown => {
      if (typeof action === 'function') {
        return (action as (d: unknown, g: unknown, e: unknown) => unknown)(
          dispatch,
          getState,
          undefined,
        );
      }
      actions.push(action as { type?: string; payload?: unknown });
      return action;
    };

    await performPendingMentionDismissal({
      status: status(false),
      action: 'plain',
      remember: false,
    })(dispatch as never, getState, undefined);

    const rejected = actions.find(
      (action) => action.type === 'pendingMentions/dismiss/rejected',
    );
    expect(rejected?.payload).toMatchObject({ skipAlert: true });

    const toast = actions.find((action) => action.type === 'alerts/show');
    expect(toast?.payload).toMatchObject({
      message: { id: 'pending-mentions.dismiss_failed' },
    });
  });
});
