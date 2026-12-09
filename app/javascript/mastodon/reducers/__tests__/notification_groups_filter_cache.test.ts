import { blockAccountSuccess } from 'mastodon/actions/accounts_typed';
import {
  fetchNotifications,
  switchNotificationsFilter,
} from 'mastodon/actions/notification_groups';
import type { ApiNotificationGroupJSON } from 'mastodon/api_types/notifications';
import { notificationGroupsReducer } from 'mastodon/reducers/notification_groups';

const mention = (id: string): ApiNotificationGroupJSON =>
  ({
    group_key: `mention-${id}`,
    type: 'mention',
    notifications_count: 1,
    sample_account_ids: ['1'],
    latest_page_notification_at: '2026-12-08T00:00:00.000Z',
    most_recent_notification_id: id,
    page_min_id: id,
    page_max_id: id,
    status_id: id,
  }) as ApiNotificationGroupJSON;

const follow = (id: string): ApiNotificationGroupJSON =>
  ({
    group_key: `follow-${id}`,
    type: 'follow',
    notifications_count: 1,
    sample_account_ids: ['2'],
    latest_page_notification_at: '2026-12-08T00:00:00.000Z',
    most_recent_notification_id: id,
    page_min_id: id,
    page_max_id: id,
  }) as ApiNotificationGroupJSON;

const keys = (state: ReturnType<typeof notificationGroupsReducer>) =>
  state.groups.flatMap((g) => (g.type === 'gap' ? [] : [g.group_key]));

const initial = () => notificationGroupsReducer(undefined, { type: '@@INIT' });

const fetched = (
  state: ReturnType<typeof notificationGroupsReducer>,
  groups: ApiNotificationGroupJSON[],
  filterType?: string,
) =>
  notificationGroupsReducer(
    state,
    fetchNotifications.fulfilled(groups, 'request', filterType ? { filterType } : undefined),
  );

const switched = (
  state: ReturnType<typeof notificationGroupsReducer>,
  from: string,
  to: string,
) =>
  notificationGroupsReducer(state, switchNotificationsFilter({ from, to }));

describe('notification filter cache', () => {
  it('shows the list written down for the filter you come back to', () => {
    let state = fetched(initial(), [mention('5'), follow('4')]);
    state = switched(state, 'all', 'noti_mention');
    state = fetched(state, [mention('5')], 'noti_mention');
    expect(keys(state)).toEqual(['mention-5']);

    state = switched(state, 'noti_mention', 'all');

    expect(keys(state)).toEqual(['mention-5', 'follow-4']);
  });

  it('leaves the current list alone the first time a filter is opened', () => {
    let state = fetched(initial(), [mention('5'), follow('4')]);

    state = switched(state, 'all', 'noti_mention');

    expect(keys(state)).toEqual(['mention-5', 'follow-4']);
  });

  it('replaces the shown list when the fresh answer for that filter arrives', () => {
    let state = fetched(initial(), [mention('5'), follow('4')]);
    state = switched(state, 'all', 'noti_mention');
    state = fetched(state, [mention('5')], 'noti_mention');
    state = switched(state, 'noti_mention', 'all');

    state = fetched(state, [mention('6'), mention('5'), follow('4')], 'all');

    expect(keys(state)).toEqual(['mention-6', 'mention-5', 'follow-4']);
  });

  it('drops an answer for a filter you have already left', () => {
    let state = fetched(initial(), [mention('5'), follow('4')]);
    state = switched(state, 'all', 'noti_mention');
    state = switched(state, 'noti_mention', 'all');

    state = fetched(state, [mention('5')], 'noti_mention');

    expect(keys(state)).toEqual(['mention-5', 'follow-4']);
  });

  it('still takes an answer that names no filter (refresh from elsewhere)', () => {
    let state = switched(initial(), 'all', 'noti_mention');

    state = fetched(state, [mention('7')]);

    expect(keys(state)).toEqual(['mention-7']);
  });

  it('never writes down the reply-queue filter', () => {
    let state = fetched(initial(), [mention('5')]);
    state = switched(state, 'all', 'noti_pending');
    state = fetched(state, [mention('5'), mention('3')], 'noti_pending');

    state = switched(state, 'noti_pending', 'all');

    expect(state.filterCache).not.toHaveProperty('noti_pending');
    expect(keys(state)).toEqual(['mention-5']);
  });

  it('keeps the pending (slow mode) groups with their filter', () => {
    let state = fetched(initial(), [mention('5')]);
    state = { ...state, pendingGroups: [] };
    state = switched(state, 'all', 'noti_mention');

    expect(state.filterCache.all?.pendingGroups).toEqual([]);
  });

  it('forgets the written-down lists when an account is blocked', () => {
    let state = fetched(initial(), [mention('5'), follow('4')]);
    state = switched(state, 'all', 'noti_mention');
    expect(state.filterCache).toHaveProperty('all');

    state = notificationGroupsReducer(
      state,
      blockAccountSuccess({
        relationship: { id: '1' },
      } as Parameters<typeof blockAccountSuccess>[0]),
    );

    expect(state.filterCache).toEqual({});
  });

  it('does nothing when the filter does not change', () => {
    let state = fetched(initial(), [mention('5')]);

    state = switched(state, 'all', 'all');

    expect(state.filterCache).toEqual({});
    expect(keys(state)).toEqual(['mention-5']);
  });
});
