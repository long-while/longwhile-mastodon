# frozen_string_literal: true

class AddIndexStatusesOnTextTrgm < ActiveRecord::Migration[8.1]
  disable_ddl_transaction!

  def change
    add_index :statuses, :text,
              name: 'index_statuses_on_text_trgm',
              using: :gin,
              opclass: :gin_trgm_ops,
              where: 'deleted_at IS NULL',
              algorithm: :concurrently,
              if_not_exists: true
  end
end
