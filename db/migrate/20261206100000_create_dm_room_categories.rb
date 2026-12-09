# frozen_string_literal: true

class CreateDmRoomCategories < ActiveRecord::Migration[8.1]
  def change
    create_table :dm_room_categories, if_not_exists: true do |t|
      t.references :account, null: false, foreign_key: { on_delete: :cascade }, index: false
      t.string :name, null: false
      t.integer :position, null: false, default: 0

      t.timestamps
    end

    add_index :dm_room_categories, [:account_id, :position], if_not_exists: true
  end
end
