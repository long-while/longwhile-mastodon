# frozen_string_literal: true

class NotifyAnnouncementWorker
  include Sidekiq::Worker

  ACTIVITY_CLASSES = %w(Announcement Status).freeze

  sidekiq_options queue: 'push', lock: :until_executed, lock_ttl: 1.hour.to_i

  def perform(activity_class_name, activity_id)
    return unless ACTIVITY_CLASSES.include?(activity_class_name)

    AnnouncementNotificationService.new.call(activity_class_name.constantize.find(activity_id))
  rescue ActiveRecord::RecordNotFound
    true
  end
end
