import {
  fetchNotifications,
  processNewNotificationForGroups,
} from 'mastodon/actions/notification_groups';
import { timelineDelete } from 'mastodon/actions/timelines_typed';
import type {
  ApiNotificationGroupJSON,
  ApiNotificationJSON,
} from 'mastodon/api_types/notifications';
import { allNotificationTypes } from 'mastodon/api_types/notifications';
import type { ApiStatusJSON } from 'mastodon/api_types/statuses';
import { notificationGroupsReducer } from 'mastodon/reducers/notification_groups';

const announcement = {
  id: null,
  content: '<p>점검 안내</p>',
  published_at: '2026-12-04T00:00:00.000Z',
};

const groupJSON = (overrides: Partial<ApiNotificationGroupJSON> = {}) =>
  ({
    group_key: 'ungrouped-1',
    type: 'announcement',
    notifications_count: 1,
    sample_account_ids: ['1'],
    latest_page_notification_at: '2026-12-04T00:00:00.000Z',
    most_recent_notification_id: '1',
    page_min_id: '1',
    page_max_id: '1',
    status_id: '99',
    announcement,
    ...overrides,
  }) as ApiNotificationGroupJSON;

const initial = () => notificationGroupsReducer(undefined, { type: '@@INIT' });

const fetched = (groups: ApiNotificationGroupJSON[]) =>
  notificationGroupsReducer(
    initial(),
    fetchNotifications.fulfilled(groups, 'request', undefined),
  );

describe('announcement notification groups', () => {
  it('is one of the notification types', () => {
    expect(allNotificationTypes).toContain('announcement');
  });

  it('keeps the target status of a pinned announcement', () => {
    const [group] = fetched([groupJSON()]).groups;

    expect(group).toMatchObject({
      type: 'announcement',
      statusId: '99',
      announcement,
      sampleAccountIds: ['1'],
    });
  });

  it('keeps the content of an admin announcement without a status', () => {
    const [group] = fetched([
      groupJSON({
        status_id: null,
        announcement: { ...announcement, id: '3' },
      }),
    ]).groups;

    expect(group).toMatchObject({
      type: 'announcement',
      statusId: undefined,
      announcement: { id: '3', content: '<p>점검 안내</p>' },
    });
  });

  it('adds a streamed announcement notification', () => {
    const notification = {
      id: '5',
      type: 'announcement',
      created_at: '2026-12-04T00:00:00.000Z',
      group_key: 'ungrouped-5',
      account: { id: '1' },
      status: { id: '42' } as ApiStatusJSON,
      announcement,
    } as unknown as ApiNotificationJSON;

    const state = notificationGroupsReducer(
      initial(),
      processNewNotificationForGroups.fulfilled(
        { notification, groupedTypes: [] },
        'request',
        notification,
      ),
    );

    const groups = [...state.groups, ...state.pendingGroups];

    expect(groups).toContainEqual(
      expect.objectContaining({
        type: 'announcement',
        statusId: '42',
        announcement,
      }),
    );
  });

  it('drops the announcement when its status is deleted', () => {
    const state = notificationGroupsReducer(
      fetched([
        groupJSON(),
        groupJSON({ group_key: 'ungrouped-2', status_id: null }),
      ]),
      timelineDelete({
        statusId: '99',
        accountId: '1',
        references: [],
        reblogOf: null,
      }),
    );

    expect(state.groups).toHaveLength(1);
    expect(state.groups[0]).toMatchObject({ group_key: 'ungrouped-2' });
  });
});
