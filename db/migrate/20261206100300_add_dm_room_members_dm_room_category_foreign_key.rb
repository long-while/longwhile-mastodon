# frozen_string_literal: true

class AddDmRoomMembersDmRoomCategoryForeignKey < ActiveRecord::Migration[8.1]
  def change
    add_foreign_key :dm_room_members, :dm_room_categories, column: :dm_room_category_id, on_delete: :nullify, validate: false
  end
end
