# frozen_string_literal: true

class AddIndexStatusesOnSpoilerTextTrgm < ActiveRecord::Migration[8.1]
  disable_ddl_transaction!

  def change
    add_index :statuses, :spoiler_text,
              name: 'index_statuses_on_spoiler_text_trgm',
              using: :gin,
              opclass: :gin_trgm_ops,
              where: "deleted_at IS NULL AND spoiler_text <> ''",
              algorithm: :concurrently,
              if_not_exists: true
  end
end
