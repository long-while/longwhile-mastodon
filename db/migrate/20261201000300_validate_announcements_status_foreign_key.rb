# frozen_string_literal: true

class ValidateAnnouncementsStatusForeignKey < ActiveRecord::Migration[8.1]
  def change
    validate_foreign_key :announcements, :statuses, column: :status_id
  end
end
