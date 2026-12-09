import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { RootState } from 'mastodon/store';

import { installAppBadge } from '../app_badge';

const counts = { notifications: 0, dms: 0 };

vi.mock('mastodon/selectors/notifications', () => ({
  selectUnreadNotificationGroupsCount: () => counts.notifications,
}));

vi.mock('mastodon/features/messages/selectors', () => ({
  selectUnreadDmCount: () => counts.dms,
}));

const createStore = () => {
  const listeners: (() => void)[] = [];

  return {
    getState: () => ({}) as RootState,
    subscribe: vi.fn((listener: () => void) => {
      listeners.push(listener);
      return () => undefined;
    }),
    emit: () => {
      listeners.forEach((listener) => {
        listener();
      });
    },
  };
};

describe('installAppBadge', () => {
  let setAppBadge: ReturnType<typeof vi.fn>;
  let clearAppBadge: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    counts.notifications = 0;
    counts.dms = 0;
    setAppBadge = vi.fn(() => Promise.resolve());
    clearAppBadge = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { setAppBadge, clearAppBadge });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'setAppBadge');
    Reflect.deleteProperty(navigator, 'clearAppBadge');
  });

  it('shows unread notifications plus unread messages', () => {
    counts.notifications = 2;
    counts.dms = 3;

    installAppBadge(createStore());

    expect(setAppBadge).toHaveBeenCalledWith(5);
  });

  it('updates only when the count changes and clears it at zero', () => {
    counts.notifications = 1;
    const store = createStore();
    installAppBadge(store);

    store.emit();
    expect(setAppBadge).toHaveBeenCalledTimes(1);

    counts.notifications = 0;
    store.emit();
    expect(clearAppBadge).toHaveBeenCalledTimes(1);
  });

  it('does nothing where badges are not supported', () => {
    Reflect.deleteProperty(navigator, 'setAppBadge');
    const store = createStore();

    installAppBadge(store);

    expect(store.subscribe).not.toHaveBeenCalled();
  });
});
