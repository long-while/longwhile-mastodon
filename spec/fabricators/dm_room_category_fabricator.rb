# frozen_string_literal: true

Fabricator(:dm_room_category) do
  account { Fabricate.build(:account) }
  name { sequence(:dm_room_category_name) { |i| "분류 #{i}" } }
end
