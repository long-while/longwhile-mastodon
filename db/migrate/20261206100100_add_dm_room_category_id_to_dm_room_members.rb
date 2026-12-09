# frozen_string_literal: true

class AddDmRoomCategoryIdToDmRoomMembers < ActiveRecord::Migration[8.1]
  def change
    add_column :dm_room_members, :dm_room_category_id, :bigint
  end
end
