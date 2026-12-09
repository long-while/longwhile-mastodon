import type { NotificationGroupAnnouncement } from 'mastodon/models/notification_group';
import { render, screen } from 'mastodon/test_helpers';

import { NotificationAnnouncement } from '../notification_announcement';

vi.mock('../notification_with_status', () => ({
  NotificationWithStatus: (props: {
    statusId: string;
    iconId: string;
    type: string;
  }) => (
    <div
      data-testid='with-status'
      data-status={props.statusId}
      data-icon={props.iconId}
      data-type={props.type}
    />
  ),
}));

const group = (
  overrides: Partial<NotificationGroupAnnouncement> = {},
): NotificationGroupAnnouncement => ({
  type: 'announcement',
  group_key: 'ungrouped-1',
  notifications_count: 1,
  most_recent_notification_id: '1',
  latest_page_notification_at: '2026-12-04T00:00:00.000Z',
  sampleAccountIds: ['1'],
  partial: false,
  statusId: undefined,
  announcement: {
    id: '3',
    content: '<p>서버 <strong>점검</strong> 안내</p>',
    published_at: '2026-12-04T00:00:00.000Z',
  },
  ...overrides,
});

describe('NotificationAnnouncement', () => {
  it('shows the content of an admin announcement with the megaphone icon', () => {
    const { container } = render(
      <NotificationAnnouncement notification={group()} unread />,
    );

    expect(
      container.querySelector('.notification-group__main__header__label')
        ?.textContent,
    ).toContain('Announcement');
    expect(container.querySelector('strong')?.textContent).toBe('점검');
    expect(container.querySelector('.icon-megaphone')).not.toBeNull();
    expect(container.querySelector('.icon-sliders')).toBeNull();
    expect(
      container.querySelector(
        '.notification-group--announcement.notification-group--unread',
      ),
    ).not.toBeNull();
  });

  it('shows the post card when the announcement points at a status', () => {
    render(
      <NotificationAnnouncement
        notification={group({ statusId: '99' })}
        unread={false}
      />,
    );

    const card = screen.getByTestId('with-status');

    expect(card.dataset.status).toBe('99');
    expect(card.dataset.icon).toBe('megaphone');
    expect(card.dataset.type).toBe('announcement');
  });
});
