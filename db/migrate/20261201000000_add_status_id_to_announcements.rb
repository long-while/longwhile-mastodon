# frozen_string_literal: true

class AddStatusIdToAnnouncements < ActiveRecord::Migration[8.1]
  def change
    add_column :announcements, :status_id, :bigint
  end
end
