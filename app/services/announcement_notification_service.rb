# frozen_string_literal: true

class AnnouncementNotificationService < BaseService
  TYPE = 'announcement'
  BATCH_SIZE = 1_000

  class << self
    def status_eligible?(status)
      status.account.announcement_account? &&
        !status.reply? &&
        !status.reblog? &&
        (status.public_visibility? || status.announcement_account_post?)
    end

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
    @activity.is_a?(Announcement) ? Announcement.published.exists?(id: @activity.id) : Status.exists?(id: @activity.id)
  end

  def claim!
    case @activity
    when Announcement then claim_announcement!
    when Status then self.class.status_eligible?(@activity)
    else false
    end
  end

  def release_claim!
    return unless @claimed

    Announcement.where(id: @activity.id).update_all(notified_at: nil)
  end

  def claim_announcement!
    return false unless @activity.published?

    @claimed = Announcement.where(id: @activity.id, notified_at: nil).update_all(notified_at: Time.now.utc) == 1
    @claimed && !(@activity.status.present? && already_notified?(@activity.status))
  end

  def already_notified?(status)
    Notification.exists?(activity_type: 'Status', activity_id: status.id, type: TYPE)
  end

  def author_id
    @activity.is_a?(Announcement) ? @activity.status&.account_id : @activity.account_id
  end

  def recipients(senders)
    User.confirmed.approved.enabled
      .joins(:account).merge(Account.without_suspended)
      .where.not(account_id: senders)
      .where.not(account_id: Block.where(account_id: senders).select(:target_account_id))
  end
end
