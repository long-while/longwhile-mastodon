# frozen_string_literal: true

class ValidateDmRoomMembersDmRoomCategoryForeignKey < ActiveRecord::Migration[8.1]
  def change
    validate_foreign_key :dm_room_members, :dm_room_categories, column: :dm_room_category_id
  end
end
