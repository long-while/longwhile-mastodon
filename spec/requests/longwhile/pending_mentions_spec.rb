# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Pending mentions contract', :inline_jobs do
  let(:alice)   { Fabricate(:user, account_attributes: { username: 'alice' }) }
  let(:bob)     { Fabricate(:account, username: 'bob') }
  let(:token)   { Fabricate(:accessible_access_token, resource_owner_id: alice.id, scopes: 'read write') }
  let(:headers) { { 'Authorization' => "Bearer #{token.token}" } }

  before do
    alice.account.follow!(bob)
    bob.follow!(alice.account)
  end

  def mention_from_bob
    PostStatusService.new.call(bob, text: 'Hello @alice')
  end

  def notification_groups
    get '/api/v2/notifications', headers: headers, params: { types: ['mention'], exclude_direct_messages: true }

    expect(response).to have_http_status(200)
    response.parsed_body
  end

  def status_json(body, status)
    body[:statuses].find { |item| item[:id] == status.id.to_s }
  end

  describe 'GET /api/v2/notifications' do
    it 'labels each mention group with the visibility of its status' do
      status = mention_from_bob

      body  = notification_groups
      group = body[:notification_groups].sole

      expect(group).to include(type: 'mention', status_id: status.id.to_s, status_visibility: 'private')
    end

    it 'reports replied as false until I answer, then true' do
      status = mention_from_bob

      expect(status_json(notification_groups, status)).to include(replied: false, favourited: false)

      PostStatusService.new.call(alice.account, text: '@bob hi', thread: status)

      expect(status_json(notification_groups, status)).to include(replied: true)
    end

    it 'reports favourited once I like the mention' do
      status = mention_from_bob
      FavouriteService.new.call(alice.account, status)

      expect(status_json(notification_groups, status)).to include(favourited: true, replied: false)
    end

    it 'does not count somebody else answering as my reply' do
      status = mention_from_bob
      PostStatusService.new.call(bob, text: '@alice again', thread: status)

      expect(status_json(notification_groups, status)).to include(replied: false)
    end

    it 'drops mentions from an account that left' do
      mention_from_bob
      bob.update!(anonymized_at: Time.now.utc)

      expect(notification_groups[:notification_groups]).to be_empty
    end
  end

  describe 'queue dismissal' do
    def group_for(body, status)
      body[:notification_groups].find { |group| group[:status_id] == status.id.to_s }
    end

    it 'labels a mention group as not dismissed until I dismiss it' do
      status = mention_from_bob

      expect(group_for(notification_groups, status)).to include(queue_dismissed: false)

      post "/api/v1/statuses/#{status.id}/queue_dismissal", headers: headers

      expect(response).to have_http_status(200)
      expect(response.parsed_body).to include(status_id: status.id.to_s, queue_dismissed: true)
      expect(group_for(notification_groups, status)).to include(queue_dismissed: true)
    end

    it 'does not notify the author or favourite the mention' do
      status = mention_from_bob

      expect { post "/api/v1/statuses/#{status.id}/queue_dismissal", headers: headers }
        .to_not(change { bob.notifications.count })
      expect(status_json(notification_groups, status)).to include(favourited: false)
    end

    it 'is idempotent and can be undone' do
      status = mention_from_bob

      2.times { post "/api/v1/statuses/#{status.id}/queue_dismissal", headers: headers }
      expect(MentionQueueDismissal.where(account: alice.account, status: status).count).to eq 1

      delete "/api/v1/statuses/#{status.id}/queue_dismissal", headers: headers

      expect(response).to have_http_status(200)
      expect(response.parsed_body).to include(queue_dismissed: false)
      expect(group_for(notification_groups, status)).to include(queue_dismissed: false)
    end

    it 'keeps dismissals per account' do
      status = mention_from_bob
      MentionQueueDismissal.create!(account: Fabricate(:account), status: status)

      expect(group_for(notification_groups, status)).to include(queue_dismissed: false)
    end

    it 'refuses posts that do not mention me' do
      status = PostStatusService.new.call(bob, text: 'no mention here')

      post "/api/v1/statuses/#{status.id}/queue_dismissal", headers: headers

      expect(response).to have_http_status(422)
      expect(MentionQueueDismissal.count).to eq 0
    end

    it 'refuses posts I cannot see' do
      stranger = Fabricate(:account)
      status = PostStatusService.new.call(stranger, text: 'followers only, no mention')

      post "/api/v1/statuses/#{status.id}/queue_dismissal", headers: headers

      expect(response).to have_http_status(404)
    end

    it 'goes away with the status' do
      status = mention_from_bob
      post "/api/v1/statuses/#{status.id}/queue_dismissal", headers: headers

      status.destroy!

      expect(MentionQueueDismissal.count).to eq 0
    end
  end

  describe 'GET /api/v1/statuses/:id' do
    it 'carries replied for the signed-in reader' do
      status = mention_from_bob
      PostStatusService.new.call(alice.account, text: '@bob hi', thread: status)

      get "/api/v1/statuses/#{status.id}", headers: headers

      expect(response).to have_http_status(200)
      expect(response.parsed_body).to include(replied: true)
    end
  end

  describe 'GET /api/v1/timelines/home' do
    it 'carries replied on statuses rendered through the relationships presenter' do
      answered = PostStatusService.new.call(bob, text: 'first')
      pending  = PostStatusService.new.call(bob, text: 'second')
      PostStatusService.new.call(alice.account, text: '@bob reply', thread: answered)

      get '/api/v1/timelines/home', headers: headers

      expect(response).to have_http_status(200)
      body = response.parsed_body
      expect(body.find { |item| item[:id] == answered.id.to_s }).to include(replied: true)
      expect(body.find { |item| item[:id] == pending.id.to_s }).to include(replied: false)
    end
  end
end
