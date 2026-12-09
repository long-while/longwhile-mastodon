# frozen_string_literal: true

class PublishScheduledAnnouncementWorker
  include Sidekiq::Worker
  include Redisable

  def perform(announcement_id)
    @announcement = Announcement.find(announcement_id)

    refresh_status_ids!

    unless @announcement.published?
      @announcement.publish!
      @announcement.notify_later!
    end

    payload = InlineRenderer.render(@announcement, nil, :announcement)
    payload = { event: :announcement, payload: payload }.to_json

    blocked_ids = accounts_blocked_by_author

    FeedManager.instance.with_active_accounts do |account|
      next if blocked_ids.include?(account.id)

      redis.publish("timeline:#{account.id}", payload) if redis.exists?("subscribed:timeline:#{account.id}")
    end
  end

  private

  def accounts_blocked_by_author
    return Set.new unless @announcement.from_status? && @announcement.status

    Block.where(account_id: @announcement.status.account_id).pluck(:target_account_id).to_set
  end

  def refresh_status_ids!
    return if @announcement.from_status?

    @announcement.status_ids = Status.from_text(@announcement.text).map(&:id)
    @announcement.save
  end
end
