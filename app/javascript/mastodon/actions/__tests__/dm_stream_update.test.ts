import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { dmChatStreamUpdate, resetDmStreamUpdateForTests } from '../dm_rooms';

const apiGetDmRooms = vi.fn();
const apiGetDmRoomStatuses = vi.fn();

vi.mock('../../api/dm_rooms', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiGetDmRooms: (url?: string) => apiGetDmRooms(url) as unknown,
  apiGetDmRoomStatuses: (roomId: string, options: unknown) =>
    apiGetDmRoomStatuses(roomId, options) as unknown,
}));

vi.mock('../importer', () => ({
  importFetchedAccounts: () => ({ type: 'ACCOUNTS_IMPORT_TEST' }),
  importFetchedStatuses: () => ({ type: 'STATUSES_IMPORT_TEST' }),
}));

let state: unknown;

const dispatch = (action: unknown): unknown => {
  if (typeof action === 'function') {
    return (action as (d: unknown, g: unknown) => unknown)(
      dispatch,
      () => state,
    );
  }

  return action;
};

const stateWith = (statusIds?: string[]) => ({
  dmRooms: { activeRoomId: statusIds ? 'room' : null, rooms: {}, order: [] },
  dmMessages: statusIds ? { room: { loaded: true, statusIds } } : {},
});

const sinceIds = () =>
  apiGetDmRoomStatuses.mock.calls.map(
    ([, options]) => (options as { sinceId?: string }).sinceId,
  );

describe('dmChatStreamUpdate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetDmStreamUpdateForTests();
    apiGetDmRooms.mockReset();
    apiGetDmRoomStatuses.mockReset();
    apiGetDmRooms.mockResolvedValue({ rooms: [], links: { refs: [] } });
    apiGetDmRoomStatuses.mockResolvedValue({
      statuses: [],
      links: { refs: [] },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the open room right away and the list later', async () => {
    state = stateWith(['5', '9']);
    dispatch(dmChatStreamUpdate());

    await vi.advanceTimersByTimeAsync(50);
    expect(sinceIds()).toEqual(['9']);
    expect(apiGetDmRooms).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    expect(apiGetDmRooms).toHaveBeenCalledTimes(1);
  });

  it('folds the user and direct stream events for one message into one read', async () => {
    state = stateWith(['9']);
    dispatch(dmChatStreamUpdate());
    dispatch(dmChatStreamUpdate());

    await vi.advanceTimersByTimeAsync(2000);
    expect(apiGetDmRoomStatuses).toHaveBeenCalledTimes(1);
    expect(apiGetDmRooms).toHaveBeenCalledTimes(1);
  });

  it('reads once more after an event lands while the room read is in flight', async () => {
    let finish: (value: unknown) => void = () => undefined;
    apiGetDmRoomStatuses.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );

    state = stateWith(['9']);
    dispatch(dmChatStreamUpdate());
    await vi.advanceTimersByTimeAsync(50);

    state = stateWith(['9', '10']);
    dispatch(dmChatStreamUpdate());
    dispatch(dmChatStreamUpdate());
    expect(apiGetDmRoomStatuses).toHaveBeenCalledTimes(1);

    finish({ statuses: [], links: { refs: [] } });
    await vi.advanceTimersByTimeAsync(50);

    expect(sinceIds()).toEqual(['9', '10']);
  });

  it('does not let a steady stream of messages starve the list', async () => {
    state = stateWith(['9']);

    for (let i = 0; i < 8; i += 1) {
      dispatch(dmChatStreamUpdate());
      await vi.advanceTimersByTimeAsync(500);
    }

    expect(apiGetDmRooms).toHaveBeenCalledTimes(1);
  });

  it('refreshes the list without delay when no room is open', async () => {
    state = stateWith();
    dispatch(dmChatStreamUpdate());

    await vi.advanceTimersByTimeAsync(50);
    expect(apiGetDmRooms).toHaveBeenCalledTimes(1);
    expect(apiGetDmRoomStatuses).not.toHaveBeenCalled();
  });
});
