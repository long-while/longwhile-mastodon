# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'API V1 Follow cleanup' do
  let(:user) { Fabricate(:user) }
  let(:me) { user.account }
  let(:scopes) { 'read:follows write:follows' }
  let(:token) { Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: scopes) }
  let(:headers) { { 'Authorization' => "Bearer #{token.token}" } }

  let(:mutual) { Fabricate(:account, username: 'mutual') }
  let(:follower) { Fabricate(:account, username: 'follower') }
  let(:followee) { Fabricate(:account, username: 'followee') }
  let(:stranger) { Fabricate(:account, username: 'stranger') }

  before do
    me.follow!(mutual)
    mutual.follow!(me)
    follower.follow!(me)
    me.follow!(followee)
    stranger.follow!(followee)
  end

  def ids_of(body)
    body[:accounts].pluck(:id)
  end

  context 'without a token' do
    let(:headers) { {} }

    it 'answers 401 and changes nothing', :aggregate_failures do
      get '/api/v1/follow_cleanup', headers: headers
      expect(response).to have_http_status(401)

      post '/api/v1/follow_cleanup', headers: headers, params: { operation: 'unfollow', account_ids: [mutual.id.to_s] }, as: :json
      expect(response).to have_http_status(401)

      expect(me.following?(mutual)).to be true
    end
  end

  context 'with a read-only token' do
    let(:scopes) { 'read:follows' }

    it 'lists but cannot clean up', :aggregate_failures do
      get '/api/v1/follow_cleanup', headers: headers
      expect(response).to have_http_status(200)

      post '/api/v1/follow_cleanup', headers: headers, params: { operation: 'unfollow', account_ids: [mutual.id.to_s] }, as: :json
      expect(response).to have_http_status(403)

      expect(me.following?(mutual)).to be true
    end
  end

  context 'with a write-only token' do
    let(:scopes) { 'write:follows' }

    it 'cannot list' do
      get '/api/v1/follow_cleanup', headers: headers

      expect(response).to have_http_status(403)
    end
  end

  describe 'GET /api/v1/follow_cleanup' do
    it 'lists mutual follows by default with the counts of all three lists', :aggregate_failures do
      get '/api/v1/follow_cleanup', headers: headers

      expect(response).to have_http_status(200)
      expect(response.parsed_body[:filter]).to eq 'mutual'
      expect(ids_of(response.parsed_body)).to eq [mutual.id.to_s]
      expect(response.parsed_body[:counts]).to eq('mutual' => 1, 'followers_only' => 1, 'following_only' => 1)
      expect(response.parsed_body[:truncated]).to be false
      expect(response.parsed_body[:accounts].first[:acct]).to eq 'mutual'
    end

    it 'lists the people who follow me but whom I do not follow' do
      get '/api/v1/follow_cleanup', headers: headers, params: { filter: 'followers_only' }

      expect(ids_of(response.parsed_body)).to eq [follower.id.to_s]
    end

    it 'lists the people I follow who do not follow me, most recent first' do
      newer = Fabricate(:account)
      me.follow!(newer)

      get '/api/v1/follow_cleanup', headers: headers, params: { filter: 'following_only' }

      expect(ids_of(response.parsed_body)).to eq [newer.id.to_s, followee.id.to_s]
    end

    it 'leaves out pending follow requests' do
      locked = Fabricate(:account, locked: true)
      Fabricate(:follow_request, account: me, target_account: locked)

      get '/api/v1/follow_cleanup', headers: headers, params: { filter: 'following_only' }

      expect(ids_of(response.parsed_body)).to_not include(locked.id.to_s)
      expect(response.parsed_body[:counts]['following_only']).to eq 1
    end

    it 'tells when the list was cut at the limit', :aggregate_failures do
      stub_const('Api::V1::FollowCleanupController::ACCOUNTS_LIMIT', 1)
      me.follow!(Fabricate(:account))

      get '/api/v1/follow_cleanup', headers: headers, params: { filter: 'following_only' }

      expect(response.parsed_body[:accounts].size).to eq 1
      expect(response.parsed_body[:counts]['following_only']).to eq 2
      expect(response.parsed_body[:truncated]).to be true
    end

    it 'rejects an unknown list in Korean', :aggregate_failures do
      get '/api/v1/follow_cleanup', headers: headers, params: { filter: 'blocked' }

      expect(response).to have_http_status(422)
      expect(response.parsed_body[:error]).to eq I18n.t('follow_cleanup.errors.invalid_filter', locale: :ko)
    end
  end

  describe 'POST /api/v1/follow_cleanup' do
    def clean_up(operation, accounts)
      post '/api/v1/follow_cleanup', headers: headers, params: { operation: operation, account_ids: accounts.map { |a| a.id.to_s } }, as: :json
    end

    it 'unfollows only the people I follow and skips the rest', :aggregate_failures do
      clean_up('unfollow', [mutual, followee, follower, stranger])

      expect(response).to have_http_status(200)
      body = response.parsed_body
      expect(body).to include(operation: 'unfollow', succeeded: 2, skipped: 2, failed: 0)
      expect(body[:succeeded_ids]).to contain_exactly(mutual.id.to_s, followee.id.to_s)
      expect(body[:skipped_ids]).to contain_exactly(follower.id.to_s, stranger.id.to_s)
      expect(body[:counts]).to eq('mutual' => 0, 'followers_only' => 2, 'following_only' => 0)
      expect(me.following?(mutual)).to be false
      expect(me.following?(followee)).to be false
      expect(mutual.following?(me)).to be true
      expect(stranger.following?(followee)).to be true
    end

    it 'removes followers and takes my posts out of their home feed', :aggregate_failures do
      expect { clean_up('remove_follower', [mutual, follower, followee]) }
        .to enqueue_sidekiq_job(UnmergeWorker).with(me.id, mutual.id, 'home')
        .and enqueue_sidekiq_job(UnmergeWorker).with(me.id, follower.id, 'home')

      body = response.parsed_body
      expect(body).to include(succeeded: 2, skipped: 1, failed: 0)
      expect(body[:skipped_ids]).to eq [followee.id.to_s]
      expect(mutual.following?(me)).to be false
      expect(follower.following?(me)).to be false
      expect(me.following?(mutual)).to be true
    end

    it 'severs both ways without leaving a block behind', :aggregate_failures do
      clean_up('sever', [mutual])

      expect(response.parsed_body).to include(succeeded: 1, skipped: 0, failed: 0)
      expect(me.following?(mutual)).to be false
      expect(mutual.following?(me)).to be false
      expect(Block.where(account: me, target_account: mutual)).to_not exist
      expect(Block.where(account: mutual, target_account: me)).to_not exist
    end

    it 'never touches relationships between other people' do
      clean_up('remove_follower', [stranger])

      expect(response.parsed_body).to include(succeeded: 0, skipped: 1)
      expect(stranger.following?(followee)).to be true
    end

    it 'reports the accounts it could not clean up and carries on with the rest', :aggregate_failures do
      allow(UnfollowService).to receive(:new).and_wrap_original do |original|
        service = original.call
        allow(service).to receive(:call).and_wrap_original do |call, source, target, *rest|
          raise Mastodon::RaceConditionError if target.id == followee.id

          call.call(source, target, *rest)
        end
        service
      end

      clean_up('unfollow', [mutual, followee])

      body = response.parsed_body
      expect(body).to include(succeeded: 1, failed: 1)
      expect(body[:failed_ids]).to eq [followee.id.to_s]
      expect(me.following?(mutual)).to be false
      expect(me.following?(followee)).to be true
    end

    it 'rejects an unknown or missing operation', :aggregate_failures do
      clean_up('block', [mutual])
      expect(response).to have_http_status(422)
      expect(response.parsed_body[:error]).to eq I18n.t('follow_cleanup.errors.invalid_operation', locale: :ko)

      post '/api/v1/follow_cleanup', headers: headers, params: { account_ids: [mutual.id.to_s] }, as: :json
      expect(response).to have_http_status(422)

      expect(me.following?(mutual)).to be true
    end

    it 'rejects malformed or empty account lists', :aggregate_failures do
      post '/api/v1/follow_cleanup', headers: headers, params: { operation: 'unfollow', account_ids: ['abc'] }, as: :json
      expect(response).to have_http_status(422)
      expect(response.parsed_body[:error]).to eq I18n.t('follow_cleanup.errors.invalid_account_ids', locale: :ko)

      post '/api/v1/follow_cleanup', headers: headers, params: { operation: 'unfollow', account_ids: [] }, as: :json
      expect(response).to have_http_status(422)

      post '/api/v1/follow_cleanup', headers: headers, params: { operation: 'unfollow', account_ids: mutual.id.to_s }, as: :json
      expect(response).to have_http_status(422)
    end

    it 'caps how many accounts one request may clean up', :aggregate_failures do
      ids = Array.new(Api::V1::FollowCleanupController::ACCOUNT_IDS_LIMIT + 1) { |i| (i + 1).to_s }

      post '/api/v1/follow_cleanup', headers: headers, params: { operation: 'unfollow', account_ids: ids }, as: :json

      expect(response).to have_http_status(422)
      expect(response.parsed_body[:error]).to eq I18n.t('follow_cleanup.errors.too_many_accounts', limit: Api::V1::FollowCleanupController::ACCOUNT_IDS_LIMIT, locale: :ko)
    end
  end
end
