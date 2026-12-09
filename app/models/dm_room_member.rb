# frozen_string_literal: true

# == Schema Information
#
# Table name: dm_room_members
#
#

class DmRoomMember < ApplicationRecord
  belongs_to :dm_room
  belongs_to :account
  belongs_to :dm_room_category, optional: true, inverse_of: :dm_room_members

  scope :visible, -> { where(hidden_at: nil) }

  validate :validate_category_owner, if: :dm_room_category_id_changed?

  def hidden?
    hidden_at.present?
  end

  def hide!
    update!(hidden_at: Time.now.utc)
  end

  def assign_category!(category)
    update!(dm_room_category: category)
  end

  private

  def validate_category_owner
    return if dm_room_category.nil? || dm_room_category.account_id == account_id

    errors.add(:base, I18n.t('dm_room_categories.errors.unknown_category'))
  end
end
