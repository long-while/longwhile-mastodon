import { describe, expect, it } from 'vitest';

import {
  categoryNameOf,
  filterRoomsByCategory,
  hasCategoryNamed,
  resolveCategoryFilter,
} from '../util/room_categories';

const FRIENDS = { id: '1', name: '친구' };
const WORK = { id: '2', name: 'Work' };
const CATEGORIES = [FRIENDS, WORK];

const room = (id: string, categoryId?: string | null) => ({
  id,
  category_id: categoryId,
});

describe('resolveCategoryFilter', () => {
  it('keeps "all" as it is', () => {
    expect(resolveCategoryFilter(null, CATEGORIES)).toBeNull();
  });

  it('keeps a category that still exists', () => {
    expect(resolveCategoryFilter('2', CATEGORIES)).toBe('2');
  });

  it('falls back to "all" once the chosen category is gone', () => {
    expect(resolveCategoryFilter('3', CATEGORIES)).toBeNull();
    expect(resolveCategoryFilter('1', [])).toBeNull();
  });
});

describe('filterRoomsByCategory', () => {
  const rooms = [room('a', '1'), room('b', null), room('c'), room('d', '2')];

  it('returns every room, sorted or not, for "all"', () => {
    expect(filterRoomsByCategory(rooms, null)).toBe(rooms);
  });

  it('keeps only the rooms in the chosen category, in list order', () => {
    expect(filterRoomsByCategory(rooms, '1').map(({ id }) => id)).toEqual([
      'a',
    ]);
    expect(filterRoomsByCategory(rooms, '2').map(({ id }) => id)).toEqual([
      'd',
    ]);
  });

  it('returns nothing for a category no room is in', () => {
    expect(filterRoomsByCategory(rooms, '9')).toEqual([]);
  });

  it('treats a room without the field as unsorted', () => {
    expect(filterRoomsByCategory([room('c')], '1')).toEqual([]);
  });
});

describe('categoryNameOf', () => {
  it('names the category of a sorted room', () => {
    expect(categoryNameOf(room('a', '2'), CATEGORIES)).toBe('Work');
  });

  it('is undefined for an unsorted room', () => {
    expect(categoryNameOf(room('b', null), CATEGORIES)).toBeUndefined();
    expect(categoryNameOf(room('c'), CATEGORIES)).toBeUndefined();
  });

  it('is undefined while the category is unknown', () => {
    expect(categoryNameOf(room('a', '1'), [])).toBeUndefined();
  });
});

describe('hasCategoryNamed', () => {
  it('matches names regardless of case and surrounding spaces', () => {
    expect(hasCategoryNamed(CATEGORIES, '  work ')).toBe(true);
    expect(hasCategoryNamed(CATEGORIES, '친구')).toBe(true);
  });

  it('does not match a new name', () => {
    expect(hasCategoryNamed(CATEGORIES, '가족')).toBe(false);
  });

  it('ignores the category being renamed', () => {
    expect(hasCategoryNamed(CATEGORIES, 'work', '2')).toBe(false);
    expect(hasCategoryNamed(CATEGORIES, 'work', '1')).toBe(true);
  });
});
