# frozen_string_literal: true

module NotificationAnnouncementConcern
  extend ActiveSupport::Concern

  include FormattingHelper

  def announcement
    activity = announcement_notification.activity

    case activity
    when Announcement then announcement_from(activity)
    when Status then status_announcement(activity)
    end
  end

  def announcement_type?
    object.type == :announcement && announcement_notification.activity.present?
  end

  def announcement_with_status?
    object.type == :announcement && object.target_status.present?
  end

  private

  def visible_status_content
    status = announcement_notification.target_status
    status ? status_content_format(status) : ''
  end

  def announcement_notification
    object.is_a?(NotificationGroup) ? object.notification : object
  end

  def announcement_from(record)
    content = record.from_status? ? visible_status_content : linkify(record.text)

    {
      id: record.id.to_s,
      content: content,
      published_at: record.published_at || record.created_at,
    }
  end

  def status_announcement(status)
    {
      id: nil,
      content: visible_status_content,
      published_at: status.created_at,
    }
  end
end
