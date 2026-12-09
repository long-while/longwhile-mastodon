# frozen_string_literal: true

class AnnouncementNotificationService < BaseService
  include Redisable

  TYPE = 'announcement'
  BATCH_SIZE = 1_000

  STATUS_MARKER_KEY = 'announcement_notified:status:%<status_id>d'
  STATUS_MARKER_TTL = 180.days

  class << self
    def remove_for(activity_type, activity_id)
      Notification.where(activity_type: activity_type, activity_id: activity_id, type: TYPE).in_batches.delete_all
    end
  end

  def call(activity)
    @activity = activity
    return unless claim!

    from_account_id = Notification.new(activity: @activity, type: TYPE).from_account_id
    return if from_account_id.nil?

    enqueue_for([from_account_id, author_id].compact)
  rescue
    release_claim!
    raise
  end

  private

  def enqueue_for(senders)
    recipients(senders).in_batches(of: BATCH_SIZE) do |batch|
      break unless still_current?

      LocalNotificationWorker.push_bulk(batch.pluck(:account_id)) do |account_id|
        [account_id, @activity.id, @activity.class.name, TYPE]
      end
    end
  end

  def still_current?
    Announcement.published.exists?(id: @activity.id)
  end

  def release_claim!
    return unless @claimed

    Announcement.where(id: @activity.id).update_all(notified_at: nil)
    redis.del(status_marker_key) if @status_marker_set
  end

  def claim!
    return false unless @activity.is_a?(Announcement) && @activity.published?

    @claimed = Announcement.where(id: @activity.id, notified_at: nil).update_all(notified_at: Time.now.utc) == 1
    return false unless @claimed
    return true if @activity.status.nil?

    first_for_status = mark_status_notified!
    first_for_status && !already_notified?(@activity.status)
  end

  def mark_status_notified!
    @status_marker_set = redis.set(status_marker_key, '1', nx: true, ex: STATUS_MARKER_TTL.to_i) ? true : false
  end

  def status_marker_key
    format(STATUS_MARKER_KEY, status_id: @activity.status_id)
  end

  def already_notified?(status)
    Notification.exists?(activity_type: 'Status', activity_id: status.id, type: TYPE)
  end

  def author_id
    @activity.status&.account_id
  end

  def recipients(senders)
    User.confirmed.approved.enabled
      .joins(:account).merge(Account.without_suspended)
      .where.not(account_id: senders)
      .where.not(account_id: Block.where(account_id: senders).select(:target_account_id))
  end
end
