# frozen_string_literal: true

class BackfillAnnouncementsNotifiedAt < ActiveRecord::Migration[8.1]
  def up
    safety_assured do
      execute <<~SQL.squish
        UPDATE announcements
           SET notified_at = COALESCE(published_at, created_at)
         WHERE notified_at IS NULL
           AND (published = TRUE OR published_at IS NOT NULL)
      SQL
    end
  end

  def down; end
end
