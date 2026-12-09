# frozen_string_literal: true

class MentionQueueDismissal < ApplicationRecord
  belongs_to :account
  belongs_to :status

  validates :status_id, uniqueness: { scope: :account_id }

  def self.dismissed_status_ids(account, status_ids)
    return Set.new if account.nil? || status_ids.empty?

    where(account: account, status_id: status_ids).pluck(:status_id).to_set
  end
end
