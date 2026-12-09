# frozen_string_literal: true

class AddIndexAnnouncementsOnStatusId < ActiveRecord::Migration[8.1]
  disable_ddl_transaction!

  def change
    add_index :announcements, :status_id,
              unique: true,
              where: 'status_id IS NOT NULL',
              algorithm: :concurrently,
              if_not_exists: true
  end
end
