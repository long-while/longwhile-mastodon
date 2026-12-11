import { describe, expect, it } from 'vitest';

import { fetchDmRoomStatuses, sendDmMessage } from '../../actions/dm_rooms';
import type { DmMessagesState } from '../dm_messages';
import { dmMessagesReducer } from '../dm_messages';

const room = (overrides = {}) => ({
  statusIds: [],
  pending: [],
  hasMore: true,
  isLoading: false,
  hasError: false,
  loaded: false,
  ...overrides,
});

const rejection = (arg: Parameters<typeof fetchDmRoomStatuses.rejected>[2]) =>
  fetchDmRoomStatuses.rejected(null, 'request-id', arg, {
    error: new Error('x'),
  });

const fulfillment = (
  arg: Parameters<typeof fetchDmRoomStatuses.fulfilled>[2],
  statusIds: string[],
) =>
  fetchDmRoomStatuses.fulfilled(
    {
      roomId: arg.roomId,
      statusIds,
      hasMore: false,
      mode: arg.sinceId ? 'append' : 'replace',
    },
    'request-id',
    arg,
  );

describe('dmMessagesReducer room loading', () => {
  it('marks a normal load as loading and clears an old error', () => {
    const state: DmMessagesState = { '1': room({ hasError: true }) };

    const next = dmMessagesReducer(
      state,
      fetchDmRoomStatuses.pending('request-id', { roomId: '1' }),
    );

    expect(next['1']).toMatchObject({ isLoading: true, hasError: false });
  });

  it('does not touch the loading state for a silent read', () => {
    const state: DmMessagesState = { '1': room({ hasError: true }) };

    const next = dmMessagesReducer(
      state,
      fetchDmRoomStatuses.pending('request-id', { roomId: '1', silent: true }),
    );

    expect(next['1']).toMatchObject({ isLoading: false, hasError: true });
  });

  it('does not create a room for a silent read', () => {
    const next = dmMessagesReducer(
      {},
      fetchDmRoomStatuses.pending('request-id', { roomId: '1', silent: true }),
    );

    expect(next['1']).toBeUndefined();
  });

  it('keeps a loaded room without messages out of the error screen when a silent read fails', () => {
    const state: DmMessagesState = { '1': room({ loaded: true }) };

    const next = dmMessagesReducer(
      state,
      rejection({ roomId: '1', silent: true }),
    );

    expect(next['1']?.hasError).toBe(false);
  });

  it('still shows the error screen when a normal first load fails', () => {
    const state: DmMessagesState = { '1': room({ isLoading: true }) };

    const next = dmMessagesReducer(state, rejection({ roomId: '1' }));

    expect(next['1']).toMatchObject({ isLoading: false, hasError: true });
  });

  it('merges silently read messages without ending another load', () => {
    const state: DmMessagesState = {
      '1': room({ loaded: true, isLoading: true, statusIds: ['5'] }),
    };

    const next = dmMessagesReducer(
      state,
      fulfillment({ roomId: '1', sinceId: '5', silent: true }, ['9']),
    );

    expect(next['1']).toMatchObject({
      statusIds: ['5', '9'],
      isLoading: true,
      loaded: true,
    });
  });

  it('finishes a normal load', () => {
    const state: DmMessagesState = { '1': room({ isLoading: true }) };

    const next = dmMessagesReducer(state, fulfillment({ roomId: '1' }, ['5']));

    expect(next['1']).toMatchObject({
      isLoading: false,
      loaded: true,
      statusIds: ['5'],
    });
  });
});

describe('dmMessagesReducer send failure', () => {
  const arg: Parameters<typeof sendDmMessage.pending>[1] = {
    roomId: '1',
    text: 'hi',
    recipientAccts: ['b'],
    recipientIds: ['2'],
    localId: 'local-1',
    idempotencyKey: 'key',
    createdAt: '2026-12-09T00:00:00Z',
  };

  const failWith = (error: unknown) => {
    const sending = dmMessagesReducer(
      { '1': room() },
      sendDmMessage.pending('request-id', arg),
    );

    return dmMessagesReducer(
      sending,
      sendDmMessage.rejected(null, 'request-id', arg, { error }),
    );
  };

  it('keeps a Korean server reason on the failed bubble', () => {
    const next = failWith({
      response: { status: 422, data: { error: '글자 수를 넘었습니다.' } },
    });

    expect(next['1']?.pending[0]).toMatchObject({
      state: 'failed',
      failureReason: '글자 수를 넘었습니다.',
    });
  });

  it('drops an English server reason so the screen shows its own text', () => {
    const next = failWith({
      response: { status: 422, data: { error: 'Validation failed' } },
    });

    expect(next['1']?.pending[0]?.failureReason).toBeUndefined();
  });
});
