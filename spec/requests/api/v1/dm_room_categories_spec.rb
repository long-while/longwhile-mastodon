# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'API V1 DM room categories' do
  let(:user)     { Fabricate(:user) }
  let(:me)       { user.account }
  let(:scopes)   { 'read:statuses write:conversations' }
  let(:token)    { Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: scopes) }
  let(:headers)  { { 'Authorization' => "Bearer #{token.token}" } }
  let(:partner)  { Fabricate(:user).account }
  let(:stranger) { Fabricate(:account) }

  before { allow(Mastodon::DmChat).to receive(:enabled?).and_return(true) }

  describe 'the feature flag' do
    it 'hides every endpoint behind a 404 when disabled', :aggregate_failures do
      allow(Mastodon::DmChat).to receive(:enabled?).and_return(false)
      room = attach(direct_status(me, partner))

      get '/api/v1/dm_room_categories', headers: headers
      expect(response).to have_http_status(404)

      post '/api/v1/dm_room_categories', headers: headers, params: { name: '친구' }
      expect(response).to have_http_status(404)

      put "/api/v1/dm_rooms/#{room.id}/category", headers: headers, params: { category_id: '' }
      expect(response).to have_http_status(404)

      expect(me.dm_room_categories).to be_empty
    end
  end

  context 'without a token' do
    let(:headers) { {} }

    it 'answers 401' do
      post '/api/v1/dm_room_categories', headers: headers, params: { name: '친구' }

      expect(response).to have_http_status(401)
    end
  end

  context 'with a read-only token' do
    let(:scopes) { 'read:statuses' }

    it 'answers 403 on writes and changes nothing', :aggregate_failures do
      category = Fabricate(:dm_room_category, account: me, name: '그대로')

      post '/api/v1/dm_room_categories', headers: headers, params: { name: '친구' }
      expect(response).to have_http_status(403)

      put "/api/v1/dm_room_categories/#{category.id}", headers: headers, params: { name: '바꿈' }
      expect(response).to have_http_status(403)

      delete "/api/v1/dm_room_categories/#{category.id}", headers: headers
      expect(response).to have_http_status(403)

      expect(category.reload.name).to eq '그대로'
    end
  end

  describe 'GET /api/v1/dm_room_categories' do
    it 'lists only my categories, in order', :aggregate_failures do
      first = Fabricate(:dm_room_category, account: me, name: '친구')
      second = Fabricate(:dm_room_category, account: me, name: '일')
      Fabricate(:dm_room_category, account: stranger, name: '남의 것')

      get '/api/v1/dm_room_categories', headers: headers

      expect(response).to have_http_status(200)
      expect(response.parsed_body).to eq [
        { 'id' => first.id.to_s, 'name' => '친구' },
        { 'id' => second.id.to_s, 'name' => '일' },
      ]
    end
  end

  describe 'POST /api/v1/dm_room_categories' do
    it 'creates a category at the end', :aggregate_failures do
      Fabricate(:dm_room_category, account: me, name: '친구')

      post '/api/v1/dm_room_categories', headers: headers, params: { name: '  일  ' }

      expect(response).to have_http_status(200)
      expect(response.parsed_body['name']).to eq '일'
      expect(me.dm_room_categories.ordered.pluck(:name)).to eq %w(친구 일)
    end

    it 'refuses a blank name with a Korean message', :aggregate_failures do
      post '/api/v1/dm_room_categories', headers: headers, params: { name: '   ' }

      expect(response).to have_http_status(422)
      expect(response.parsed_body['error']).to eq I18n.t('dm_room_categories.errors.blank_name', locale: :ko)
    end

    it 'refuses a name that is not a string' do
      post '/api/v1/dm_room_categories', headers: headers, params: { name: { foo: 'bar' } }

      expect(response).to have_http_status(422)
    end

    it 'refuses a name over 20 characters' do
      post '/api/v1/dm_room_categories', headers: headers, params: { name: 'a' * 21 }

      expect(response.parsed_body['error']).to eq I18n.t('dm_room_categories.errors.name_too_long', max: 20, locale: :ko)
    end

    it 'refuses a duplicate name' do
      Fabricate(:dm_room_category, account: me, name: '친구')

      post '/api/v1/dm_room_categories', headers: headers, params: { name: '친구' }

      expect(response.parsed_body['error']).to eq I18n.t('dm_room_categories.errors.duplicate_name', locale: :ko)
    end

    it 'refuses a category over the limit', :aggregate_failures do
      Fabricate.times(DmRoomCategory::PER_ACCOUNT_LIMIT, :dm_room_category, account: me)

      post '/api/v1/dm_room_categories', headers: headers, params: { name: '하나 더' }

      expect(response).to have_http_status(422)
      expect(response.parsed_body['error']).to eq I18n.t('dm_room_categories.errors.limit', limit: DmRoomCategory::PER_ACCOUNT_LIMIT, locale: :ko)
      expect(me.dm_room_categories.count).to eq DmRoomCategory::PER_ACCOUNT_LIMIT
    end
  end

  describe 'PUT /api/v1/dm_room_categories/:id' do
    it 'renames my category' do
      category = Fabricate(:dm_room_category, account: me, name: '친구')

      put "/api/v1/dm_room_categories/#{category.id}", headers: headers, params: { name: '오랜 친구' }

      expect(response.parsed_body).to eq('id' => category.id.to_s, 'name' => '오랜 친구')
    end

    it 'answers 404 for someone else’s category and leaves it alone', :aggregate_failures do
      category = Fabricate(:dm_room_category, account: stranger, name: '남의 것')

      put "/api/v1/dm_room_categories/#{category.id}", headers: headers, params: { name: '내 것' }

      expect(response).to have_http_status(404)
      expect(category.reload.name).to eq '남의 것'
    end
  end

  describe 'DELETE /api/v1/dm_room_categories/:id' do
    it 'deletes the category and returns its rooms to no category', :aggregate_failures do
      category = Fabricate(:dm_room_category, account: me)
      room = attach(direct_status(me, partner))
      membership_of(room, me).assign_category!(category)

      delete "/api/v1/dm_room_categories/#{category.id}", headers: headers

      expect(response).to have_http_status(200)
      expect(DmRoomCategory.exists?(category.id)).to be false
      expect(membership_of(room, me).dm_room_category_id).to be_nil
    end

    it 'answers 404 for someone else’s category' do
      category = Fabricate(:dm_room_category, account: stranger)

      delete "/api/v1/dm_room_categories/#{category.id}", headers: headers

      expect(response).to have_http_status(404)
    end
  end

  describe 'PUT /api/v1/dm_rooms/:id/category' do
    let(:room)     { attach(direct_status(me, partner)) }
    let(:category) { Fabricate(:dm_room_category, account: me) }

    it 'puts the room in my category and says so in the room JSON', :aggregate_failures do
      put "/api/v1/dm_rooms/#{room.id}/category", headers: headers, params: { category_id: category.id }

      expect(response).to have_http_status(200)
      expect(response.parsed_body['category_id']).to eq category.id.to_s
      expect(membership_of(room, me).dm_room_category_id).to eq category.id
    end

    it 'takes the room out of its category when the id is blank', :aggregate_failures do
      membership_of(room, me).assign_category!(category)

      put "/api/v1/dm_rooms/#{room.id}/category", headers: headers, params: { category_id: nil }, as: :json

      expect(response).to have_http_status(200)
      expect(response.parsed_body['category_id']).to be_nil
      expect(membership_of(room, me).dm_room_category_id).to be_nil
    end

    it 'refuses someone else’s category', :aggregate_failures do
      foreign = Fabricate(:dm_room_category, account: partner)

      put "/api/v1/dm_rooms/#{room.id}/category", headers: headers, params: { category_id: foreign.id }

      expect(response).to have_http_status(422)
      expect(response.parsed_body['error']).to eq I18n.t('dm_room_categories.errors.unknown_category', locale: :ko)
      expect(membership_of(room, me).dm_room_category_id).to be_nil
    end

    it 'refuses a category id that is not a scalar' do
      put "/api/v1/dm_rooms/#{room.id}/category", headers: headers, params: { category_id: { foo: 1 } }

      expect(response).to have_http_status(422)
    end

    it 'answers 404 for a room I am not in', :aggregate_failures do
      other_room = attach(direct_status(partner, stranger))

      put "/api/v1/dm_rooms/#{other_room.id}/category", headers: headers, params: { category_id: category.id }

      expect(response).to have_http_status(404)
      expect(other_room.dm_room_members.where.not(dm_room_category_id: nil)).to be_empty
    end

    it 'never shows my category to the other member', :aggregate_failures do
      membership_of(room, me).assign_category!(category)
      partner_token = Fabricate(:accessible_access_token, resource_owner_id: partner.user.id, scopes: 'read:statuses')
      partner_headers = { 'Authorization' => "Bearer #{partner_token.token}" }

      get "/api/v1/dm_rooms/#{room.id}", headers: partner_headers
      expect(response.parsed_body['category_id']).to be_nil

      get '/api/v1/dm_rooms', headers: partner_headers
      expect(response.parsed_body.pluck('category_id')).to eq [nil]
    end
  end

  describe 'PUT /api/v1/dm_rooms/category' do
    let(:third)    { Fabricate(:user).account }
    let(:first)    { attach(direct_status(me, partner)) }
    let(:second)   { attach(direct_status(me, third)) }
    let(:category) { Fabricate(:dm_room_category, account: me) }

    it 'puts every selected room in my category at once', :aggregate_failures do
      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: [first.id, second.id], category_id: category.id }

      expect(response).to have_http_status(200)
      expect(response.parsed_body['room_ids']).to contain_exactly(first.id.to_s, second.id.to_s)
      expect(response.parsed_body['category_id']).to eq category.id.to_s
      expect(membership_of(first, me).dm_room_category_id).to eq category.id
      expect(membership_of(second, me).dm_room_category_id).to eq category.id
    end

    it 'moves rooms out of another folder of mine', :aggregate_failures do
      other = Fabricate(:dm_room_category, account: me)
      membership_of(first, me).assign_category!(other)

      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: [first.id], category_id: category.id }, as: :json

      expect(response).to have_http_status(200)
      expect(membership_of(first, me).dm_room_category_id).to eq category.id
    end

    it 'takes the selected rooms out of their folders when the id is blank', :aggregate_failures do
      membership_of(first, me).assign_category!(category)
      membership_of(second, me).assign_category!(category)

      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: [first.id, second.id], category_id: '' }

      expect(response).to have_http_status(200)
      expect(response.parsed_body['category_id']).to be_nil
      expect(membership_of(first, me).dm_room_category_id).to be_nil
      expect(membership_of(second, me).dm_room_category_id).to be_nil
    end

    it 'never touches the other members’ folders', :aggregate_failures do
      theirs = Fabricate(:dm_room_category, account: partner)
      membership_of(first, partner).assign_category!(theirs)

      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: [first.id], category_id: '' }

      expect(response).to have_http_status(200)
      expect(membership_of(first, partner).dm_room_category_id).to eq theirs.id
    end

    it 'refuses someone else’s category and changes nothing', :aggregate_failures do
      foreign = Fabricate(:dm_room_category, account: partner)

      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: [first.id, second.id], category_id: foreign.id }

      expect(response).to have_http_status(422)
      expect(response.parsed_body['error']).to eq I18n.t('dm_room_categories.errors.unknown_category', locale: :ko)
      expect(membership_of(first, me).dm_room_category_id).to be_nil
      expect(membership_of(second, me).dm_room_category_id).to be_nil
    end

    it 'answers 422, not 500, when the folder is deleted right after it was found', :aggregate_failures do
      vanished = DmRoomCategory.new(account: me)
      vanished.id = DmRoomCategory.maximum(:id).to_i + 1_000
      allow_any_instance_of(Api::V1::DmRoomsController).to receive(:requested_category).and_return(vanished) # rubocop:disable RSpec/AnyInstance

      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: [first.id], category_id: '1' }

      expect(response).to have_http_status(422)
      expect(response.parsed_body['error']).to eq I18n.t('dm_room_categories.errors.unknown_category', locale: :ko)
      expect(membership_of(first, me).dm_room_category_id).to be_nil
    end

    it 'answers 404 and changes nothing when one room is not mine', :aggregate_failures do
      not_mine = attach(direct_status(partner, stranger))

      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: [first.id, not_mine.id], category_id: category.id }

      expect(response).to have_http_status(404)
      expect(membership_of(first, me).dm_room_category_id).to be_nil
      expect(not_mine.dm_room_members.where.not(dm_room_category_id: nil)).to be_empty
    end

    it 'refuses more rooms than the limit', :aggregate_failures do
      ids = (1..(Api::V1::DmRoomsController::BATCH_CATEGORY_LIMIT + 1)).to_a

      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: ids, category_id: category.id }

      expect(response).to have_http_status(422)
      expect(response.parsed_body['error']).to eq I18n.t('dm_rooms.errors.too_many_rooms', max: Api::V1::DmRoomsController::BATCH_CATEGORY_LIMIT, locale: :ko)
    end

    it 'counts a repeated id once' do
      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: [first.id, first.id], category_id: category.id }

      expect(response).to have_http_status(200)
    end

    it 'refuses missing, empty or malformed ids', :aggregate_failures do
      put '/api/v1/dm_rooms/category', headers: headers, params: { category_id: category.id }
      expect(response).to have_http_status(422)
      expect(response.parsed_body['error']).to eq I18n.t('dm_rooms.errors.no_rooms', locale: :ko)

      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: [], category_id: category.id }, as: :json
      expect(response).to have_http_status(422)

      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: { foo: first.id }, category_id: category.id }
      expect(response).to have_http_status(422)

      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: ['abc'], category_id: category.id }
      expect(response).to have_http_status(422)

      expect(membership_of(first, me).dm_room_category_id).to be_nil
    end

    it 'needs the write scope' do
      read_token = Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read:statuses')

      put '/api/v1/dm_rooms/category', headers: { 'Authorization' => "Bearer #{read_token.token}" }, params: { ids: [first.id], category_id: category.id }

      expect(response).to have_http_status(403)
    end

    it 'is hidden behind a 404 when the feature is off' do
      allow(Mastodon::DmChat).to receive(:enabled?).and_return(false)

      put '/api/v1/dm_rooms/category', headers: headers, params: { ids: [first.id], category_id: category.id }

      expect(response).to have_http_status(404)
    end
  end

  describe 'GET /api/v1/dm_rooms' do
    it 'reports each room my category', :aggregate_failures do
      category = Fabricate(:dm_room_category, account: me)
      sorted = attach(direct_status(me, partner))
      unsorted = attach(direct_status(me, stranger))
      membership_of(sorted, me).assign_category!(category)

      get '/api/v1/dm_rooms', headers: headers

      ids = response.parsed_body.to_h { |room| [room['id'], room['category_id']] }
      expect(ids).to eq(sorted.id.to_s => category.id.to_s, unsorted.id.to_s => nil)
    end
  end

  private

  def direct_status(author, recipient, thread: nil)
    status = Fabricate(:status, account: author, visibility: :direct, thread: thread)
    status.mentions.create(account: recipient)
    status
  end

  def attach(status)
    DmRoom.attach_status!(status)
  end

  def membership_of(room, account)
    DmRoomMember.find_by(dm_room_id: room.id, account_id: account.id)
  end
end
