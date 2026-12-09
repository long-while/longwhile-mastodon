import { fromJS } from 'immutable';

import {
  dismissPendingMention,
  restorePendingMention,
} from 'mastodon/actions/pending_mentions';
import type { NotificationGroup } from 'mastodon/models/notification_group';
import { notificationGroupsReducer } from 'mastodon/reducers/notification_groups';
import type { RootState } from 'mastodon/store';

import { selectPendingMentionGroups } from '../notifications';

const mention = (statusId: string, queueDismissed = false) =>
  ({
    type: 'mention',
    group_key: `mention-${statusId}`,
    statusId,
    visibility: 'private',
    queueDismissed,
    sampleAccountIds: ['1'],
    partial: false,
    notifications_count: 1,
    most_recent_notification_id: statusId,
    latest_page_notification_at: '2026-12-01T00:00:00.000Z',
  }) as unknown as NotificationGroup;

const waiting = { favourited: false, replied: false };

const stateWith = (
  groups: NotificationGroup[],
  statuses: Record<string, { favourited: boolean; replied: boolean }> = {
    '1': waiting,
    '2': waiting,
  },
) =>
  ({
    notificationGroups: { groups },
    statuses: fromJS(
      Object.fromEntries(
        Object.entries(statuses).map(([id, flags]) => [id, { id, ...flags }]),
      ),
    ),
  }) as unknown as RootState;

const keys = (state: RootState) =>
  selectPendingMentionGroups(state).map((group) =>
    group.type === 'gap' ? 'gap' : group.group_key,
  );

describe('selectPendingMentionGroups', () => {
  it('keeps mentions that are still waiting', () => {
    expect(keys(stateWith([mention('1'), mention('2')]))).toEqual([
      'mention-1',
      'mention-2',
    ]);
  });

  it('keeps a favourited mention until Stop waiting', () => {
    const state = stateWith([mention('1')], {
      '1': { favourited: true, replied: false },
    });

    expect(keys(state)).toEqual(['mention-1']);
  });

  it('drops mentions I replied to', () => {
    const state = stateWith([mention('1')], {
      '1': { favourited: false, replied: true },
    });

    expect(keys(state)).toEqual([]);
  });

  it('drops mentions removed with Stop waiting', () => {
    expect(keys(stateWith([mention('1', true), mention('2')]))).toEqual([
      'mention-2',
    ]);
  });
});

describe('notificationGroupsReducer and Stop waiting', () => {
  const base = notificationGroupsReducer(undefined, { type: '@@init' });
  const withGroups = { ...base, groups: [mention('1')], pendingGroups: [] };
  const arg = { statusId: '1' };

  const dismissedOf = (state: typeof base) =>
    (state.groups[0] as unknown as { queueDismissed: boolean }).queueDismissed;

  it('removes the mention as soon as it is tapped', () => {
    const next = notificationGroupsReducer(
      withGroups,
      dismissPendingMention.pending('req', arg),
    );

    expect(dismissedOf(next)).toBe(true);
  });

  it('brings it back when the request fails', () => {
    const pending = notificationGroupsReducer(
      withGroups,
      dismissPendingMention.pending('req', arg),
    );
    const failed = notificationGroupsReducer(
      pending,
      dismissPendingMention.rejected(new Error('network'), 'req', arg),
    );

    expect(dismissedOf(failed)).toBe(false);
  });

  it('brings it back on undo', () => {
    const dismissed = { ...base, groups: [mention('1', true)], pendingGroups: [] };
    const restored = notificationGroupsReducer(
      dismissed,
      restorePendingMention.pending('req', arg),
    );

    expect(dismissedOf(restored)).toBe(false);
  });
});
