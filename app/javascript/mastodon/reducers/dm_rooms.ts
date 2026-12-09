import { createReducer } from '@reduxjs/toolkit';

import type {
  ApiDmReadStateJSON,
  ApiDmRoomCategoryJSON,
  ApiDmRoomJSON,
} from 'mastodon/api_types/dm_rooms';
import { compareIds } from 'mastodon/features/messages/util/compare_ids';

import {
  createDmRoom,
  createDmRoomCategory,
  deleteDmRoomCategory,
  fetchDmRoom,
  fetchDmRoomCategories,
  fetchDmRooms,
  leaveDmRoom,
  markDmRoomRead,
  setActiveDmRoom,
  addDmRoomMembers,
  removeDmRoomMember,
  renameDmRoomCategory,
  setDmRoomCategory,
  setDmRoomsCategory,
  setDmRoomNickname,
  setDmRoomTitle,
  setDmStreamConnected,
  updateDmReadState,
} from '../actions/dm_rooms';

export interface DmRoomsState {
  rooms: Record<string, ApiDmRoomJSON>;
  order: string[];
  next?: string;
  isLoading: boolean;
  loaded: boolean;

  activeRoomId?: string;

  streamConnected: boolean;

  hasError: boolean;

  categories: ApiDmRoomCategoryJSON[];
  categoriesLoaded: boolean;
  categoriesFailed: boolean;
}

const initialState: DmRoomsState = {
  rooms: {},
  order: [],
  next: undefined,
  isLoading: false,
  loaded: false,
  hasError: false,
  activeRoomId: undefined,
  categories: [],
  categoriesLoaded: false,
  categoriesFailed: false,

  streamConnected: true,
};

const compareCursors = (a: string | null, b: string | null) => {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;

  return compareIds(a, b);
};

const mergeReadStates = (
  before: ApiDmReadStateJSON[] | undefined,
  next: ApiDmReadStateJSON[] | undefined,
): ApiDmReadStateJSON[] | undefined => {
  if (!next) return before;
  if (!before || before.length === 0) return next;

  return next.map((state) => {
    const previous = before.find(
      (candidate) => candidate.account_id === state.account_id,
    );

    if (!previous) return state;

    if (compareCursors(previous.last_read_status_id, state.last_read_status_id) <= 0) {
      return state;
    }

    return {
      account_id: previous.account_id,
      last_read_status_id: previous.last_read_status_id,
    };
  });
};

const store = (state: DmRoomsState, room: ApiDmRoomJSON) => {
  state.rooms[room.id] = {
    ...room,
    participant_read_states: mergeReadStates(
      state.rooms[room.id]?.participant_read_states,
      room.participant_read_states,
    ),
  };
};

export const dmRoomsReducer = createReducer(initialState, (builder) => {
  builder
    .addCase(fetchDmRooms.pending, (state) => {
      state.isLoading = true;
      state.hasError = false;
    })
    .addCase(fetchDmRooms.rejected, (state) => {
      state.isLoading = false;
      if (!state.loaded) state.hasError = true;
    })
    .addCase(fetchDmRooms.fulfilled, (state, { payload, meta }) => {
      state.isLoading = false;
      state.loaded = true;
      state.hasError = false;

      const ids = payload.rooms.map((room) => room.id);

      payload.rooms.forEach((room) => {
        store(state, room);
      });

      const arg = meta.arg as { url?: string; refresh?: boolean } | undefined;

      if (arg?.refresh) {
        state.order = [...ids, ...state.order.filter((id) => !ids.includes(id))];

        state.next ??= payload.next;

        return;
      }

      state.next = payload.next;

      state.order = arg?.url
        ? [...state.order.filter((id) => !ids.includes(id)), ...ids]
        : ids;
    })
    .addCase(setActiveDmRoom, (state, { payload }) => {
      state.activeRoomId = payload.roomId;
    })
    .addCase(setDmStreamConnected, (state, { payload }) => {
      state.streamConnected = payload.connected;
    })
    .addCase(fetchDmRoom.fulfilled, (state, { payload }) => {
      store(state, payload);
    })
    .addCase(createDmRoom.fulfilled, (state, { payload }) => {
      store(state, payload);

      if (!state.order.includes(payload.id)) {
        state.order.unshift(payload.id);
      }
    })
    .addCase(markDmRoomRead.fulfilled, (state, { payload }) => {
      store(state, payload);
    })
    .addCase(setDmRoomTitle.fulfilled, (state, { payload }) => {
      store(state, payload);
    })
    .addCase(addDmRoomMembers.fulfilled, (state, { payload }) => {
      store(state, payload);
    })
    .addCase(removeDmRoomMember.fulfilled, (state, { payload }) => {
      store(state, payload);
    })
    .addCase(setDmRoomNickname.fulfilled, (state, { payload }) => {
      store(state, payload);
    })
    .addCase(setDmRoomCategory.fulfilled, (state, { payload }) => {
      store(state, payload);
    })
    .addCase(setDmRoomsCategory.fulfilled, (state, { payload }) => {
      payload.room_ids.forEach((roomId) => {
        const room = state.rooms[roomId];
        if (room) room.category_id = payload.category_id;
      });
    })
    .addCase(fetchDmRoomCategories.fulfilled, (state, { payload }) => {
      state.categories = payload;
      state.categoriesLoaded = true;
      state.categoriesFailed = false;
    })
    .addCase(fetchDmRoomCategories.rejected, (state) => {
      state.categoriesFailed = true;
    })
    .addCase(createDmRoomCategory.fulfilled, (state, { payload }) => {
      state.categories.push(payload);
    })
    .addCase(renameDmRoomCategory.fulfilled, (state, { payload }) => {
      state.categories = state.categories.map((category) =>
        category.id === payload.id ? payload : category,
      );
    })
    .addCase(deleteDmRoomCategory.fulfilled, (state, { payload }) => {
      state.categories = state.categories.filter(
        (category) => category.id !== payload.id,
      );

      Object.values(state.rooms).forEach((room) => {
        if (room.category_id === payload.id) room.category_id = null;
      });
    })
    .addCase(updateDmReadState, (state, { payload }) => {
      const room = state.rooms[payload.roomId];

      if (!room) return;

      const before = room.participant_read_states ?? [];
      const others = before.filter(
        (candidate) => candidate.account_id !== payload.accountId,
      );
      const previous = before.find(
        (candidate) => candidate.account_id === payload.accountId,
      );

      if (
        previous &&
        compareCursors(previous.last_read_status_id, payload.lastReadStatusId) >=
          0
      ) {
        return;
      }

      if (!previous) return;

      room.participant_read_states = [
        ...others,
        {
          account_id: payload.accountId,
          last_read_status_id: payload.lastReadStatusId,
        },
      ];
    })
    .addCase(leaveDmRoom.fulfilled, (state, { payload }) => {
      state.order = state.order.filter((id) => id !== payload.roomId);
      state.rooms = Object.fromEntries(
        Object.entries(state.rooms).filter(([id]) => id !== payload.roomId),
      );
    });
});
