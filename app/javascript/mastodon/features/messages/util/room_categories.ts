import type {
  ApiDmRoomCategoryJSON,
  ApiDmRoomJSON,
} from 'mastodon/api_types/dm_rooms';

export const CATEGORY_NAME_MAX = 20;
export const CATEGORIES_PER_ACCOUNT = 10;

export const resolveCategoryFilter = (
  activeId: string | null,
  categories: ApiDmRoomCategoryJSON[],
): string | null => {
  if (activeId === null) return null;

  return categories.some((category) => category.id === activeId)
    ? activeId
    : null;
};

export const filterRoomsByCategory = <
  T extends Pick<ApiDmRoomJSON, 'category_id'>,
>(
  rooms: T[],
  categoryId: string | null,
): T[] => {
  if (categoryId === null) return rooms;

  return rooms.filter((room) => room.category_id === categoryId);
};

export const categoryNameOf = (
  room: Pick<ApiDmRoomJSON, 'category_id'>,
  categories: ApiDmRoomCategoryJSON[],
): string | undefined => {
  if (!room.category_id) return undefined;

  return categories.find((category) => category.id === room.category_id)?.name;
};

export const hasCategoryNamed = (
  categories: ApiDmRoomCategoryJSON[],
  name: string,
  exceptId?: string,
): boolean => {
  const needle = name.trim().toLowerCase();

  return categories.some(
    (category) =>
      category.id !== exceptId && category.name.toLowerCase() === needle,
  );
};
