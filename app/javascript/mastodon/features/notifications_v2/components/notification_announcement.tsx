import { FormattedMessage } from 'react-intl';

import classNames from 'classnames';

import MegaphoneIcon from '@/styles/bird-theme-svg/megaphone.svg?react';
import { Icon } from 'mastodon/components/icon';
import { RelativeTimestamp } from 'mastodon/components/relative_timestamp';
import type { NotificationGroupAnnouncement } from 'mastodon/models/notification_group';

import type { LabelRenderer } from './notification_group_with_status';
import { NotificationWithStatus } from './notification_with_status';

const label = (
  <FormattedMessage
    id='notification.announcement'
    defaultMessage='Announcement'
  />
);

const labelRenderer: LabelRenderer = () => label;

const AnnouncementContent: React.FC<{
  notification: NotificationGroupAnnouncement;
  unread: boolean;
}> = ({ notification, unread }) => {
  const timestamp =
    notification.announcement.published_at ||
    notification.latest_page_notification_at;

  return (
    <div
      role='button'
      className={classNames(
        'notification-group notification-group--announcement focusable',
        { 'notification-group--unread': unread },
      )}
      tabIndex={0}
    >
      <div className='notification-group__icon'>
        <Icon id='megaphone' icon={MegaphoneIcon} />
      </div>

      <div className='notification-group__main'>
        <div className='notification-group__main__header'>
          <div className='notification-group__main__header__label'>
            {label}
            {timestamp && <RelativeTimestamp timestamp={timestamp} />}
          </div>
        </div>

        <div
          className='notification-group__main__additional-content notification-group__announcement translate'
          dangerouslySetInnerHTML={{
            __html: notification.announcement.content,
          }}
        />
      </div>
    </div>
  );
};

export const NotificationAnnouncement: React.FC<{
  notification: NotificationGroupAnnouncement;
  unread: boolean;
}> = ({ notification, unread }) => {
  if (!notification.statusId) {
    return <AnnouncementContent notification={notification} unread={unread} />;
  }

  return (
    <NotificationWithStatus
      type='announcement'
      icon={MegaphoneIcon}
      iconId='megaphone'
      accountIds={notification.sampleAccountIds}
      count={notification.notifications_count}
      statusId={notification.statusId}
      labelRenderer={labelRenderer}
      unread={unread}
    />
  );
};
