# frozen_string_literal: true

class AnnounceStatusService < BaseService
  def call(status)
    @status = status
    announcement = find_or_build_announcement

    return announcement if announcement.persisted? && announcement.published?

    announcement.text = Announcement.text_for(status)
    publish(announcement)
    announcement.save!

    PublishScheduledAnnouncementWorker.perform_async(announcement.id)
    announcement.notify_later!
    announcement
  rescue ActiveRecord::RecordNotUnique
    Announcement.find_by!(status_id: status.id)
  end

  private

  def find_or_build_announcement
    Announcement.find_or_initialize_by(status_id: @status.id)
  end

  def publish(announcement)
    announcement.assign_attributes(
      published: true,
      published_at: Time.now.utc,
      scheduled_at: nil,
      starts_at: nil,
      ends_at: nil,
      all_day: false
    )
  end
end
