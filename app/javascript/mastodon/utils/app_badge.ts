import { selectUnreadDmCount } from 'mastodon/features/messages/selectors';
import { selectUnreadNotificationGroupsCount } from 'mastodon/selectors/notifications';
import { applyBadge, writeBadgeCount } from 'mastodon/service_worker/app_badge';
import type { RootState } from 'mastodon/store';

interface BadgeStore {
  getState: () => RootState;
  subscribe: (listener: () => void) => () => void;
}

export const countAppBadge = (state: RootState): number =>
  selectUnreadNotificationGroupsCount(state) + selectUnreadDmCount(state);

export const supportsAppBadge = () =>
  typeof navigator !== 'undefined' && 'setAppBadge' in navigator;

export const installAppBadge = (store: BadgeStore) => {
  if (!supportsAppBadge()) return () => undefined;

  let last = -1;

  const update = () => {
    const count = countAppBadge(store.getState());
    if (count === last) return;

    last = count;
    void applyBadge(navigator, count);
    if ('caches' in window) void writeBadgeCount(window.caches, count);
  };

  update();
  return store.subscribe(update);
};
