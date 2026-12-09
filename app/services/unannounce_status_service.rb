# frozen_string_literal: true

class UnannounceStatusService < BaseService
  def call(status)
    announcement = Announcement.find_by(status_id: status.id)
    return if announcement.nil?

    was_published = announcement.published?
    announcement.destroy!
    UnpublishAnnouncementWorker.perform_async(announcement.id) if was_published

    announcement
  end
end
