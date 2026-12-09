# frozen_string_literal: true

class REST::DmRoomCategorySerializer < ActiveModel::Serializer
  attributes :id, :name

  def id
    object.id.to_s
  end
end
