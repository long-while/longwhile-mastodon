# frozen_string_literal: true

class AddAnnouncementsStatusForeignKey < ActiveRecord::Migration[8.1]
  def change
    add_foreign_key :announcements, :statuses, column: :status_id, on_delete: :cascade, validate: false
  end
end
