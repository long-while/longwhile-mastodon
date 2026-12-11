import { beforeEach, describe, expect, it, vi } from 'vitest';

import { markDmRoomRead } from '../dm_rooms';

const apiMarkDmRoomRead = vi.fn();

vi.mock('../../api/dm_rooms', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiMarkDmRoomRead: (roomId: string, statusId?: string) =>
    apiMarkDmRoomRead(roomId, statusId) as unknown,
}));

const dispatch = (action: unknown): unknown =>
  typeof action === 'function'
    ? (action as (d: unknown, g: unknown) => unknown)(dispatch, () => ({}))
    : action;

const markRead = () =>
  dispatch(
    markDmRoomRead({ roomId: '1', statusId: '10', skipAlert: true }),
  ) as Promise<{ meta: { requestStatus: string } }>;

const rejected = (status: number) =>
  Object.assign(new Error('x'), { response: { status } });

beforeEach(() => {
  apiMarkDmRoomRead.mockReset();
});

describe('markDmRoomRead', () => {
  it('retries once without the status id when the room does not know it', async () => {
    apiMarkDmRoomRead
      .mockRejectedValueOnce(rejected(422))
      .mockResolvedValueOnce({ id: '1' });

    const result = await markRead();

    expect(result.meta.requestStatus).toBe('fulfilled');
    expect(apiMarkDmRoomRead.mock.calls).toEqual([
      ['1', '10'],
      ['1', undefined],
    ]);
  });

  it('does not retry other failures', async () => {
    apiMarkDmRoomRead.mockRejectedValueOnce(rejected(500));

    const result = await markRead();

    expect(result.meta.requestStatus).toBe('rejected');
    expect(apiMarkDmRoomRead).toHaveBeenCalledTimes(1);
  });
});
