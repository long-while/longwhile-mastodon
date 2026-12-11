import { createAction } from '@reduxjs/toolkit';

import {
  apiAddDmRoomMembers,
  apiCreateDmRoom,
  apiCreateDmRoomCategory,
  apiDeleteDmMessageForRedraft,
  apiDeleteDmRoomCategory,
  apiEditDmMessage,
  apiHideDmMessage,
  apiSendDmMessage,
  apiGetDmRoom,
  apiGetDmRoomCategories,
  apiGetDmRooms,
  apiGetDmRoomStatuses,
  apiLeaveDmRoom,
  apiMarkDmRoomRead,
  apiRemoveDmRoomMember,
  apiRenameDmRoomCategory,
  apiSetDmRoomCategory,
  apiSetDmRoomsCategory,
  apiSetDmRoomNickname,
  apiSetDmRoomTitle,
} from 'mastodon/api/dm_rooms';
import {
  selectDmRoomMessages,
  selectDmRooms,
} from 'mastodon/features/messages/selectors';
import type { PollResult } from 'mastodon/features/messages/util/fallback_poller';
import {
  createSendQueue,
  newerId,
} from 'mastodon/features/messages/util/reply_target';
import {
  createDataLoadingThunk,
  createThunk,
} from 'mastodon/store/typed_functions';

import { refreshLimitsAfterRejection } from './character_limit';
import { importFetchedAccounts, importFetchedStatuses } from './importer';
import { deleteFromTimelines } from './timelines';

const enqueueDmSend = createSendQueue();

const responseStatusOf = (error: unknown) =>
  (error as { response?: { status?: number } } | undefined)?.response?.status;

const nextLinkOf = (links: { refs: { rel: string; uri: string }[] }) =>
  links.refs.find((link) => link.rel === 'next')?.uri;

export const setActiveDmRoom = createAction<{ roomId?: string }>(
  'dm_rooms/set_active',
);

export const setDmStreamConnected = createAction<{ connected: boolean }>(
  'dm_rooms/set_stream_connected',
);

export const dmMessageReceived = createAction(
  'dm_rooms/message_received',
  () => ({
    payload: undefined,
    meta: { sound: 'boop' },
  }),
);

export const updateDmReadState = createAction<{
  roomId: string;
  accountId: string;
  lastReadStatusId: string;
}>('dm_rooms/update_read_state');

export const discardDmMessage = createAction<{
  roomId: string;
  localId: string;
}>('dm_messages/discard');

export const fetchDmRooms = createDataLoadingThunk(
  'dm_rooms/fetch',
  async ({
    url,
  }: { url?: string; refresh?: boolean; skipAlert?: boolean } = {}) => {
    const { rooms, links } = await apiGetDmRooms(url);

    return { rooms, next: nextLinkOf(links) };
  },
  ({ rooms, next }, { dispatch }) => {
    dispatch(importFetchedAccounts(rooms.flatMap((room) => room.accounts)));

    return { rooms, next };
  },
  { useLoadingBar: false },
);

export const fetchDmRoom = createDataLoadingThunk(
  'dm_rooms/fetch_one',
  ({ roomId }: { roomId: string; skipAlert?: boolean }) => apiGetDmRoom(roomId),
  (room, { dispatch }) => {
    dispatch(importFetchedAccounts(room.accounts));

    return room;
  },
);

export const createDmRoom = createDataLoadingThunk(
  'dm_rooms/create',
  ({ accountIds }: { accountIds: string[] }) => apiCreateDmRoom(accountIds),
  (room, { dispatch }) => {
    dispatch(importFetchedAccounts(room.accounts));

    return room;
  },
);

export const leaveDmRoom = createDataLoadingThunk(
  'dm_rooms/leave',
  async ({ roomId }: { roomId: string; skipAlert?: boolean }) => {
    await apiLeaveDmRoom(roomId);

    return { roomId };
  },
);

export const setDmRoomTitle = createDataLoadingThunk(
  'dm_rooms/set_title',
  ({ roomId, title }: { roomId: string; title: string; skipAlert?: boolean }) =>
    apiSetDmRoomTitle(roomId, title),
);

export const markDmRoomRead = createDataLoadingThunk(
  'dm_rooms/read',
  async ({
    roomId,
    statusId,
  }: {
    roomId: string;
    statusId?: string;
    skipAlert?: boolean;
  }) => {
    try {
      return await apiMarkDmRoomRead(roomId, statusId);
    } catch (error) {
      if (!statusId || responseStatusOf(error) !== 422) throw error;

      return apiMarkDmRoomRead(roomId);
    }
  },
  { useLoadingBar: false },
);

export const sendDmMessage = createDataLoadingThunk(
  'dm_messages/send',
  (
    {
      roomId,
      text,
      inReplyToId,
      fallbackInReplyToId,
      recipientAccts,
      recipientIds,
      mediaIds,
      idempotencyKey,
    }: {
      roomId: string;
      text: string;

      skipAlert?: boolean;

      inReplyToId?: string;

      fallbackInReplyToId?: string;
      recipientAccts: string[];
      recipientIds: string[];
      mediaIds?: string[];

      localId: string;
      idempotencyKey: string;
      createdAt: string;
    },
    { dispatch },
  ) =>
    enqueueDmSend(roomId, async (previousSentId) => {
      const send = (target?: string) =>
        apiSendDmMessage({
          text,
          inReplyToId: target,
          recipientAccts,
          recipientIds,
          mediaIds,
          idempotencyKey,
        });

      const target = newerId(inReplyToId, previousSentId);

      try {
        return await send(target);
      } catch (error) {
        if (
          !target ||
          target === fallbackInReplyToId ||
          responseStatusOf(error) !== 404
        ) {
          dispatch(refreshLimitsAfterRejection(error));
          throw error;
        }

        return send(fallbackInReplyToId);
      }
    }),
  (status, { dispatch, actionArg }) => {
    dispatch(importFetchedStatuses([status]));

    return { roomId: actionArg.roomId, statusIds: [status.id] };
  },
);

export const addDmRoomMembers = createDataLoadingThunk(
  'dm_rooms/add_members',
  ({ roomId, accountIds }: { roomId: string; accountIds: string[] }) =>
    apiAddDmRoomMembers(roomId, accountIds),
  (room, { dispatch }) => {
    dispatch(importFetchedAccounts(room.accounts));

    return room;
  },
);

export const removeDmRoomMember = createDataLoadingThunk(
  'dm_rooms/remove_member',
  ({ roomId, accountId }: { roomId: string; accountId: string }) =>
    apiRemoveDmRoomMember(roomId, accountId),
  (room, { dispatch }) => {
    dispatch(importFetchedAccounts(room.accounts));

    return room;
  },
);

export const setDmRoomNickname = createDataLoadingThunk(
  'dm_rooms/set_nickname',
  ({
    roomId,
    accountId,
    nickname,
  }: {
    roomId: string;
    accountId: string;
    nickname: string;
  }) => apiSetDmRoomNickname(roomId, accountId, nickname),
);

export const fetchDmRoomCategories = createDataLoadingThunk(
  'dm_rooms/fetch_categories',
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  (_args: { skipAlert?: boolean } = {}) => apiGetDmRoomCategories(),
  { useLoadingBar: false },
);

export const createDmRoomCategory = createDataLoadingThunk(
  'dm_rooms/create_category',
  ({ name }: { name: string }) => apiCreateDmRoomCategory(name),
);

export const renameDmRoomCategory = createDataLoadingThunk(
  'dm_rooms/rename_category',
  ({ id, name }: { id: string; name: string }) =>
    apiRenameDmRoomCategory(id, name),
);

export const deleteDmRoomCategory = createDataLoadingThunk(
  'dm_rooms/delete_category',
  async ({ id }: { id: string }) => {
    await apiDeleteDmRoomCategory(id);

    return { id };
  },
);

export const setDmRoomCategory = createDataLoadingThunk(
  'dm_rooms/set_category',
  ({ roomId, categoryId }: { roomId: string; categoryId: string | null }) =>
    apiSetDmRoomCategory(roomId, categoryId),
);

export const setDmRoomsCategory = createDataLoadingThunk(
  'dm_rooms/set_rooms_category',
  ({ roomIds, categoryId }: { roomIds: string[]; categoryId: string | null }) =>
    apiSetDmRoomsCategory(roomIds, categoryId),
);

export const hideDmMessage = createDataLoadingThunk(
  'dm_messages/hide',
  async ({ roomId, statusId }: { roomId: string; statusId: string }) => {
    await apiHideDmMessage(roomId, statusId);

    return { roomId, statusId };
  },
  { useLoadingBar: false },
);

export const editDmMessage = createDataLoadingThunk(
  'dm_messages/edit',
  ({
    statusId,
    text,
    recipientAccts,
    mediaIds,
  }: {
    roomId: string;
    statusId: string;
    text: string;
    recipientAccts: string[];
    mediaIds?: string[];

    skipAlert?: boolean;
  }) => apiEditDmMessage({ statusId, text, recipientAccts, mediaIds }),
  (status, { dispatch }) => {
    dispatch(importFetchedStatuses([status]));

    return status;
  },
);

export const redraftDmMessage = createDataLoadingThunk(
  'dm_messages/redraft',
  ({ statusId }: { roomId: string; statusId: string }) =>
    apiDeleteDmMessageForRedraft(statusId),
  (status, { dispatch, actionArg }) => {
    dispatch(deleteFromTimelines(actionArg.statusId));

    return { roomId: actionArg.roomId, text: status.text ?? '' };
  },
);

export const fetchDmRoomStatuses = createDataLoadingThunk(
  'dm_messages/fetch',
  ({
    roomId,
    maxId,
    sinceId,
  }: {
    roomId: string;
    maxId?: string;
    sinceId?: string;
    skipAlert?: boolean;
    silent?: boolean;
  }) => apiGetDmRoomStatuses(roomId, { maxId, sinceId }),
  ({ statuses, links }, { dispatch, actionArg }) => {
    dispatch(importFetchedStatuses(statuses));

    return {
      roomId: actionArg.roomId,
      statusIds: statuses.map((status) => status.id),

      hasMore: Boolean(nextLinkOf(links)),

      mode: actionArg.sinceId
        ? ('append' as const)
        : actionArg.maxId
          ? ('prepend' as const)
          : ('replace' as const),
    };
  },
  { useLoadingBar: false },
);

export const pollDmChat = createThunk(
  'dm_rooms/poll',
  async (_arg, { dispatch, getState }): Promise<PollResult> => {
    try {
      await dispatch(fetchDmRooms({ refresh: true, skipAlert: true })).unwrap();

      const state: unknown = getState();
      const roomId = selectDmRooms(state).activeRoomId;

      const room = roomId ? selectDmRoomMessages(state, roomId) : undefined;

      if (roomId && room?.loaded) {
        const ids = room.statusIds;

        await dispatch(
          fetchDmRoomStatuses({
            roomId,
            sinceId: ids[ids.length - 1],
            skipAlert: true,
            silent: true,
          }),
        ).unwrap();
      }

      return 'ok';
    } catch (rejection) {
      const status = (
        rejection as { error?: { response?: { status?: number } } }
      ).error?.response?.status;

      return status === 401 ? 'stop' : 'error';
    }
  },
);

const ROOM_COALESCE_MS = 30;
const LIST_SYNC_DELAY = 1000;
const LIST_SYNC_MAX_WAIT = 3000;

let roomTimer: ReturnType<typeof setTimeout> | undefined;
let roomInFlight = false;
let roomAgain = false;
let listTimer: ReturnType<typeof setTimeout> | undefined;
let listRequestedSince: number | null = null;

interface StreamThunkApi {
  dispatch: (action: unknown) => unknown;
  getState: () => unknown;
}

const activeRoomId = (getState: () => unknown) =>
  selectDmRooms(getState()).activeRoomId;

const readActiveRoom = async ({ dispatch, getState }: StreamThunkApi) => {
  const roomId = activeRoomId(getState);
  if (!roomId) return;

  const ids = selectDmRoomMessages(getState(), roomId)?.statusIds ?? [];

  await dispatch(
    fetchDmRoomStatuses({
      roomId,
      sinceId: ids[ids.length - 1],
      skipAlert: true,
    }),
  );
};

const scheduleRoomRead = (api: StreamThunkApi) => {
  if (roomInFlight) {
    roomAgain = true;
    return;
  }
  if (roomTimer) return;

  roomTimer = setTimeout(() => {
    roomTimer = undefined;
    roomInFlight = true;

    void readActiveRoom(api).finally(() => {
      roomInFlight = false;
      if (!roomAgain) return;

      roomAgain = false;
      scheduleRoomRead(api);
    });
  }, ROOM_COALESCE_MS);
};

const scheduleListSync = ({ dispatch }: StreamThunkApi, delay: number) => {
  const now = Date.now();
  listRequestedSince ??= now;

  const deadline = listRequestedSince + LIST_SYNC_MAX_WAIT;
  clearTimeout(listTimer);
  listTimer = setTimeout(
    () => {
      listTimer = undefined;
      listRequestedSince = null;
      void dispatch(fetchDmRooms({ refresh: true, skipAlert: true }));
    },
    Math.max(0, Math.min(delay, deadline - now)),
  );
};

export const resetDmStreamUpdateForTests = () => {
  clearTimeout(roomTimer);
  clearTimeout(listTimer);
  roomTimer = undefined;
  listTimer = undefined;
  roomInFlight = false;
  roomAgain = false;
  listRequestedSince = null;
};

export const dmChatStreamUpdate = createThunk(
  'dm_rooms/stream_update',
  (_arg, { dispatch, getState }) => {
    const api: StreamThunkApi = { dispatch, getState };

    if (!activeRoomId(getState)) {
      scheduleListSync(api, ROOM_COALESCE_MS);
      return;
    }

    scheduleRoomRead(api);
    scheduleListSync(api, LIST_SYNC_DELAY);
  },
);
