# frozen_string_literal: true

class DmRoomCategory < ApplicationRecord
  PER_ACCOUNT_LIMIT = 10
  NAME_LENGTH_LIMIT = 20

  belongs_to :account
  has_many :dm_room_members, inverse_of: :dm_room_category, dependent: nil

  validate :validate_name
  validate :validate_account_categories_limit, on: :create

  before_create :place_last

  scope :ordered, -> { order(:position, :id) }

  normalizes :name, with: ->(name) { name.gsub(BookmarkFolder::EDGE_BLANKS, '') }

  def self.with_account_lock(account)
    transaction do
      connection.execute(sanitize_sql_array(['SELECT pg_advisory_xact_lock(hashtextextended(?, 0))', "#{table_name}:#{account.id}"]))
      yield
    end
  end

  def self.create_for!(account, name)
    with_account_lock(account) { account.dm_room_categories.create!(name: name) }
  end

  def rename!(new_name)
    self.class.with_account_lock(account) { update!(name: new_name) }
  end

  private

  def validate_name
    if name.blank?
      errors.add(:base, I18n.t('dm_room_categories.errors.blank_name'))
    elsif name.length > NAME_LENGTH_LIMIT
      errors.add(:base, I18n.t('dm_room_categories.errors.name_too_long', max: NAME_LENGTH_LIMIT))
    elsif duplicate_name?
      errors.add(:base, I18n.t('dm_room_categories.errors.duplicate_name'))
    end
  end

  def duplicate_name?
    return false if account.nil?

    account.dm_room_categories.where.not(id: id).exists?(['lower(name) = lower(?)', name])
  end

  def validate_account_categories_limit
    return unless account && account.dm_room_categories.count >= PER_ACCOUNT_LIMIT

    errors.add(:base, I18n.t('dm_room_categories.errors.limit', limit: PER_ACCOUNT_LIMIT))
  end

  def place_last
    self.position = (account.dm_room_categories.maximum(:position) || -1) + 1
  end
end
