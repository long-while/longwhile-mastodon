# frozen_string_literal: true

class BackfillMentionQueueDismissalsFromFavourites < ActiveRecord::Migration[8.1]
  def up
    safety_assured do
      execute <<~SQL.squish
        INSERT INTO mention_queue_dismissals (account_id, status_id, created_at, updated_at)
        SELECT DISTINCT favourites.account_id, favourites.status_id, NOW(), NOW()
          FROM favourites
          JOIN mentions ON mentions.status_id = favourites.status_id
                       AND mentions.account_id = favourites.account_id
          JOIN accounts ON accounts.id = favourites.account_id
         WHERE accounts.domain IS NULL
        ON CONFLICT (account_id, status_id) DO NOTHING
      SQL
    end
  end

  def down; end
end
