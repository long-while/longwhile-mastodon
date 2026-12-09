import type { IconProp } from 'mastodon/components/icon';

export interface MenuItemIcon {
  id: string;
  icon: IconProp;
}

interface BaseMenuItem {
  text: string;
  dangerous?: boolean;
  icon?: MenuItemIcon;
}

export interface ActionMenuItem extends BaseMenuItem {
  action: () => void;
}

export interface LinkMenuItem extends BaseMenuItem {
  to: string;
}

export interface ExternalLinkMenuItem extends BaseMenuItem {
  href: string;
  target?: string;
  method?: 'post' | 'put' | 'delete';
}

export type MenuItem =
  | ActionMenuItem
  | LinkMenuItem
  | ExternalLinkMenuItem
  | null;

export const isMenuItem = (item: unknown): item is MenuItem => {
  if (item === null) {
    return true;
  }

  return typeof item === 'object' && 'text' in item;
};

export const isActionItem = (item: unknown): item is ActionMenuItem => {
  if (!item || !isMenuItem(item)) {
    return false;
  }

  return 'action' in item;
};

export const isExternalLinkItem = (
  item: unknown,
): item is ExternalLinkMenuItem => {
  if (!item || !isMenuItem(item)) {
    return false;
  }

  return 'href' in item;
};

export const hiddenSeparatorIndexes = (
  items: readonly unknown[],
): Set<number> => {
  const hidden = new Set<number>();
  let seenItem = false;
  let pending: number | null = null;

  for (let i = 0; i < items.length; i++) {
    if (items[i] !== null) {
      seenItem = true;
      pending = null;
      continue;
    }

    if (!seenItem || pending !== null) {
      hidden.add(i);
      continue;
    }

    pending = i;
  }

  if (pending !== null) hidden.add(pending);

  return hidden;
};
