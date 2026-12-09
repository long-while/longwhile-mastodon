# frozen_string_literal: true

class Notification::AnnouncementVisibility
  def initialize(recipient, statuses)
    @recipient = recipient
    @statuses  = statuses.compact.uniq
    @visible   = {}
  end

  def visible?(status)
    return false if status.nil? || @recipient.nil?

    @visible.fetch(status.id) { @visible[status.id] = compute(status) }
  end

  private

  def compute(status)
    author = status.account
    return false if author.nil? || (author.unavailable? && !author.anonymized?)
    return true if author.id == @recipient.id
    return false if blocking_author_ids.include?(author.id)
    return true if same_answer_as_policy?(status)

    ThreadHead::SocialStatusPolicy.new(@recipient, status).show?
  end

  def same_answer_as_policy?(status)
    return false if status.reblog? || status.direct_visibility? || status.limited_visibility?

    status.public_visibility? ||
      status.announcement_account_post? ||
      ((status.private_visibility? || status.unlisted_visibility?) && pinned_status_ids.include?(status.id))
  end

  def blocking_author_ids
    @blocking_author_ids ||= Block.where(account_id: @statuses.map(&:account_id).uniq, target_account_id: @recipient.id).pluck(:account_id).to_set
  end

  def pinned_status_ids
    @pinned_status_ids ||= Announcement.published.where(status_id: @statuses.map(&:id)).pluck(:status_id).to_set
  end
end
