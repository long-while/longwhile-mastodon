# frozen_string_literal: true

class CreateMentionQueueDismissals < ActiveRecord::Migration[8.1]
  def change
    create_table :mention_queue_dismissals do |t|
      t.references :account, null: false, index: false, foreign_key: { on_delete: :cascade }
      t.references :status, null: false, foreign_key: { on_delete: :cascade }
      t.timestamps
    end

    add_index :mention_queue_dismissals, [:account_id, :status_id], unique: true
  end
end
