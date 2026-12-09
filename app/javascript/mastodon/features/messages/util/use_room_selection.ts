import { useCallback, useEffect, useMemo, useState } from 'react';

import { defineMessages } from 'react-intl';

import { isFulfilled } from '@reduxjs/toolkit';

import { showAlert } from 'mastodon/actions/alerts';
import { setDmRoomsCategory } from 'mastodon/actions/dm_rooms';
import { openModal } from 'mastodon/actions/modal';
import type { ApiDmRoomCategoryJSON } from 'mastodon/api_types/dm_rooms';
import { useAppDispatch } from 'mastodon/store';

export const BATCH_LIMIT = 100;

const messages = defineMessages({
  moved: {
    id: 'messages.categories.select.moved',
    defaultMessage:
      'Moved {count, plural, one {# conversation} other {# conversations}} to ‘{name}’.',
  },
  removed: {
    id: 'messages.categories.select.removed',
    defaultMessage:
      'Took {count, plural, one {# conversation} other {# conversations}} out of their folders.',
  },
});

const chunk = (ids: string[]) => {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
    chunks.push(ids.slice(i, i + BATCH_LIMIT));
  }
  return chunks;
};

const useSelectedIds = (visibleRoomIds: string[], resetKey: unknown) => {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  const selected = useMemo(
    () => visibleRoomIds.filter((id) => picked.has(id)),
    [picked, visibleRoomIds],
  );

  const toggle = useCallback((roomId: string) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(roomId)) next.delete(roomId);
      else next.add(roomId);
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    setPicked(new Set(visibleRoomIds));
  }, [visibleRoomIds]);

  const clear = useCallback(() => {
    setPicked(new Set());
  }, []);

  useEffect(() => {
    clear();
  }, [resetKey, clear]);

  return { selected, selectedSet: picked, toggle, selectAll, clear };
};

export const useRoomSelection = ({
  visibleRoomIds,
  categories,
  activeCategory,
}: {
  visibleRoomIds: string[];
  categories: ApiDmRoomCategoryJSON[];
  activeCategory: string | null;
}) => {
  const dispatch = useAppDispatch();
  const [selecting, setSelecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const { selected, selectedSet, toggle, selectAll, clear } = useSelectedIds(
    visibleRoomIds,
    activeCategory,
  );

  const changeSelecting = useCallback(
    (next: boolean) => {
      setSelecting(next);
      if (!next) clear();
    },
    [clear],
  );

  const send = useCallback(
    async (roomIds: string[], categoryId: string | null) => {
      setBusy(true);
      let done = 0;
      for (const ids of chunk(roomIds)) {
        const result = await dispatch(
          setDmRoomsCategory({ roomIds: ids, categoryId }),
        );
        if (!isFulfilled(result)) break;
        done += ids.length;
      }
      setBusy(false);
      return done;
    },
    [dispatch],
  );

  const finish = useCallback(
    (done: number, total: number, categoryId: string | null) => {
      if (done === 0) return;

      const name = categories.find((c) => c.id === categoryId)?.name ?? '';
      dispatch(
        showAlert({
          message: categoryId ? messages.moved : messages.removed,
          values: { count: done, name },
        }),
      );
      if (done === total) changeSelecting(false);
    },
    [categories, changeSelecting, dispatch],
  );

  const apply = useCallback(
    (roomIds: string[], categoryId: string | null) => {
      if (roomIds.length === 0 || busy) return;
      void send(roomIds, categoryId).then((done) => {
        finish(done, roomIds.length, categoryId);
        return done;
      });
    },
    [busy, finish, send],
  );

  const moveSelected = useCallback(() => {
    if (selected.length === 0 || busy) return;
    const roomIds = selected;
    dispatch(
      openModal({
        modalType: 'DM_CATEGORY_MOVE',
        modalProps: {
          count: roomIds.length,
          excludeId: activeCategory,
          onMove: (categoryId: string) => {
            apply(roomIds, categoryId);
          },
        },
      }),
    );
  }, [activeCategory, apply, busy, dispatch, selected]);

  const removeSelected = useCallback(() => {
    apply(selected, null);
  }, [apply, selected]);

  return {
    selecting,
    changeSelecting,
    selected,
    selectedSet,
    toggle,
    selectAll,
    clear,
    busy,
    moveSelected,
    removeSelected,
  };
};
