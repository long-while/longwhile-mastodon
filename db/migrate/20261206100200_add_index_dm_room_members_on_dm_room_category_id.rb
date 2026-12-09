# frozen_string_literal: true

class AddIndexDmRoomMembersOnDmRoomCategoryId < ActiveRecord::Migration[8.1]
  disable_ddl_transaction!

  def change
    add_index :dm_room_members, :dm_room_category_id,
              where: 'dm_room_category_id IS NOT NULL',
              algorithm: :concurrently,
              if_not_exists: true
  end
end
