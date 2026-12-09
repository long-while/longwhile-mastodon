import { describe, expect, it } from 'vitest';

import {
  createDmRoomCategory,
  deleteDmRoomCategory,
  fetchDmRoomCategories,
  renameDmRoomCategory,
  setDmRoomCategory,
} from '../../actions/dm_rooms';
import type { ApiDmRoomJSON } from '../../api_types/dm_rooms';
import type { DmRoomsState } from '../dm_rooms';
import { dmRoomsReducer } from '../dm_rooms';

const room = (id: string, categoryId: string | null): ApiDmRoomJSON => ({
  id,
  accounts: [],
  last_status: null,
  unread_count: 0,
  root_status_id: null,
  last_read_status_id: null,
  is_group: false,
  is_local: true,
  title: null,
  category_id: categoryId,
});

const initial = (): DmRoomsState =>
  dmRoomsReducer(undefined, { type: 'test/init' });

const withCategories = (): DmRoomsState => ({
  ...initial(),
  rooms: { a: room('a', '1'), b: room('b', '2'), c: room('c', null) },
  order: ['a', 'b', 'c'],
  categories: [
    { id: '1', name: '친구' },
    { id: '2', name: '일' },
  ],
  categoriesLoaded: true,
});

describe('dmRoomsReducer categories', () => {
  it('starts with no categories and not loaded', () => {
    expect(initial()).toMatchObject({
      categories: [],
      categoriesLoaded: false,
      categoriesFailed: false,
    });
  });

  it('stores the fetched categories in server order', () => {
    const categories = [
      { id: '2', name: '일' },
      { id: '1', name: '친구' },
    ];

    const next = dmRoomsReducer(
      { ...initial(), categoriesFailed: true },
      fetchDmRoomCategories.fulfilled(categories, 'request-id', {}),
    );

    expect(next).toMatchObject({
      categories,
      categoriesLoaded: true,
      categoriesFailed: false,
    });
  });

  it('remembers a failed fetch', () => {
    const next = dmRoomsReducer(
      initial(),
      fetchDmRoomCategories.rejected(
        null,
        'request-id',
        {},
        {
          error: new Error('x'),
        },
      ),
    );

    expect(next.categoriesFailed).toBe(true);
  });

  it('adds a new category at the end', () => {
    const next = dmRoomsReducer(
      withCategories(),
      createDmRoomCategory.fulfilled({ id: '3', name: '가족' }, 'request-id', {
        name: '가족',
      }),
    );

    expect(next.categories.map(({ id }) => id)).toEqual(['1', '2', '3']);
  });

  it('renames a category in place', () => {
    const next = dmRoomsReducer(
      withCategories(),
      renameDmRoomCategory.fulfilled(
        { id: '1', name: '오랜 친구' },
        'request-id',
        {
          id: '1',
          name: '오랜 친구',
        },
      ),
    );

    expect(next.categories).toEqual([
      { id: '1', name: '오랜 친구' },
      { id: '2', name: '일' },
    ]);
  });

  it('drops a deleted category and takes its rooms out of it', () => {
    const next = dmRoomsReducer(
      withCategories(),
      deleteDmRoomCategory.fulfilled({ id: '1' }, 'request-id', { id: '1' }),
    );

    expect(next.categories.map(({ id }) => id)).toEqual(['2']);
    expect(next.rooms.a?.category_id).toBeNull();
    expect(next.rooms.b?.category_id).toBe('2');
    expect(next.order).toEqual(['a', 'b', 'c']);
  });

  it('stores the room returned when its category is set', () => {
    const next = dmRoomsReducer(
      withCategories(),
      setDmRoomCategory.fulfilled(room('c', '2'), 'request-id', {
        roomId: 'c',
        categoryId: '2',
      }),
    );

    expect(next.rooms.c?.category_id).toBe('2');
    expect(next.order).toEqual(['a', 'b', 'c']);
  });
});
