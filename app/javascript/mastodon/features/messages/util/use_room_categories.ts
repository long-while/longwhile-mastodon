import { useCallback, useEffect } from 'react';

import { fetchDmRoomCategories } from 'mastodon/actions/dm_rooms';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { selectDmRooms } from '../selectors';

export const useRoomCategories = ({ refresh = false } = {}) => {
  const dispatch = useAppDispatch();
  const categories = useAppSelector((state) => selectDmRooms(state).categories);
  const loaded = useAppSelector(
    (state) => selectDmRooms(state).categoriesLoaded,
  );
  const failed = useAppSelector(
    (state) => selectDmRooms(state).categoriesFailed,
  );

  const reload = useCallback(() => {
    void dispatch(fetchDmRoomCategories({ skipAlert: true }));
  }, [dispatch]);

  useEffect(() => {
    if (refresh || !loaded) reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, reload]);

  return { categories, loaded, failed: failed && !loaded, reload };
};
