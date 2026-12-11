# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Api::V1::MultiAccountsController', type: :request do
  let(:same_origin_headers) { { 'Origin' => "https://#{Rails.configuration.x.local_domain}" } }

  describe 'POST /api/v1/multi_accounts/consume' do
    let(:user) { Fabricate(:user) }
    let(:application) do
      Doorkeeper::Application.create!(
        name: 'MultiAccount',
        redirect_uri: 'https://example.com/callback'
      )
    end
    let(:access_token) do
      Fabricate(
        :access_token,
        application: application,
        resource_owner_id: user.id,
        multi_account: false,
        purpose: nil,
        long_lived: false
      )
    end
    let(:token_response) { instance_double(Doorkeeper::OAuth::TokenResponse, token: access_token, status: :ok) }
    let(:authorization_request) { instance_double(Doorkeeper::OAuth::AuthorizationCodeRequest, authorize: token_response) }
    let(:grant) { instance_double(Doorkeeper::AccessGrant, application_id: application.id) }

    before do
      @original_multi_account_config = Rails.configuration.x.multi_account.dup
      Rails.configuration.x.multi_account[:client_id] = application.uid
      Rails.configuration.x.multi_account[:redirect_uri] = application.redirect_uri

      allow(MultiAccounts::StateStore).to receive(:consume!).and_return({})
      allow(Doorkeeper::Application).to receive(:find_by).and_return(application)
      allow(Doorkeeper::OAuth::Client).to receive(:new).and_return(instance_double(Doorkeeper::OAuth::Client))
      allow(Doorkeeper::OAuth::AuthorizationCodeRequest).to receive(:new).and_return(authorization_request)
      allow(Doorkeeper.config.access_grant_model).to receive(:by_token).and_return(grant)
    end

    after do
      Rails.configuration.x.multi_account = ActiveSupport::HashWithIndifferentAccess.new(@original_multi_account_config)
    end

    let(:payload) do
      {
        payload: {
          state: 'test-state',
          nonce: 'nonce',
          authorization_code: 'code'
        }
      }
    end

    context 'when refresh flow is enabled' do
      before do
        allow(MultiAccountConfig).to receive(:retain_tokens?).and_call_original
        allow(MultiAccountConfig).to receive(:refresh_flow_enabled?).and_return(true)
      end

      it 'marks the token as long-lived multi-account refresh' do
        post '/api/v1/multi_accounts/consume', params: payload

        expect(response).to have_http_status(:ok)
        access_token.reload
        expect(access_token.multi_account).to be(true)
        expect(access_token.long_lived).to be(true)
        expect(access_token.purpose).to eq('multi_account_refresh')
      end
    end

    context 'when the state names the user who started adding the account' do
      let(:initiator) { Fabricate(:user) }

      before do
        allow(MultiAccounts::StateStore).to receive(:consume!).and_return({ user_id: initiator.id }.with_indifferent_access)
        allow(MultiAccountConfig).to receive(:refresh_flow_enabled?).and_return(true)
      end

      it 'links the two users' do
        post '/api/v1/multi_accounts/consume', params: payload

        expect(response).to have_http_status(200)
        expect(MultiAccountLink.linked?(initiator.id, user.id)).to be(true)
        expect(MultiAccountLink.linked?(user.id, initiator.id)).to be(true)
      end

      it 'revokes the new token and reports an error when the accounts cannot be linked' do
        allow(MultiAccountLink).to receive(:link!).and_raise(ActiveRecord::StatementInvalid, 'boom')

        post '/api/v1/multi_accounts/consume', params: payload

        expect(response).to have_http_status(500)
        expect(response.parsed_body).to_not have_key('token')
        expect(access_token.reload.revoked_at).to be_present
      end

      it 'answers 422 with a code and revokes the new token when the group is full' do
        allow(MultiAccountLink).to receive(:link!).and_raise(MultiAccountLink::GroupTooLargeError, 'too big')

        post '/api/v1/multi_accounts/consume', params: payload

        expect(response).to have_http_status(422)
        expect(response.parsed_body).to include(code: 'multi_account_group_too_large')
        expect(response.parsed_body).to_not have_key('token')
        expect(access_token.reload.revoked_at).to be_present
      end
    end

    context 'when refresh flow is disabled' do
      before do
        allow(MultiAccountConfig).to receive(:retain_tokens?).and_call_original
        allow(MultiAccountConfig).to receive(:refresh_flow_enabled?).and_return(false)
      end

      it 'marks the token as a standard multi-account token' do
        post '/api/v1/multi_accounts/consume', params: payload

        expect(response).to have_http_status(:ok)
        access_token.reload
        expect(access_token.multi_account).to be(true)
        expect(access_token.long_lived).to be(false)
        expect(access_token.purpose).to be_nil
      end
    end
  end

  describe 'POST /api/v1/multi_accounts/session/refresh' do
    let(:user) { Fabricate(:user) }
    let(:access_token) { Fabricate(:access_token, resource_owner_id: user.id, multi_account: true) }
    let(:result) { MultiAccounts::RefreshService::Result.new(access_token: access_token, account: user.account, user: user) }
    let(:service_instance) { instance_double(MultiAccounts::RefreshService, call: result) }

    let(:session_user) { Fabricate(:user) }

    before do
      allow(MultiAccountConfig).to receive(:refresh_flow_enabled?).and_return(true)
      allow(MultiAccounts::RefreshService).to receive(:new).and_return(service_instance)
      sign_in(session_user)
    end

    it 'returns refreshed token payload' do
      post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: 'refresh-token' }, headers: same_origin_headers

      expect(MultiAccounts::RefreshService).to have_received(:new).with(
        refresh_token: 'refresh-token',
        request: kind_of(ActionDispatch::Request),
        session_user: session_user
      )
      expect(response).to have_http_status(:ok)
      body = JSON.parse(response.body)
      expect(body['token']).to eq(access_token.token)
      expect(body['scope']).to eq(access_token.scopes.to_s)
      expect(body['account']['id']).to eq(user.account.id.to_s)
    end

    context 'when refresh flow is disabled' do
      before do
        allow(MultiAccountConfig).to receive(:refresh_flow_enabled?).and_return(false)
      end

      it 'returns forbidden' do
        post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: 'refresh-token' }, headers: same_origin_headers

        expect(response).to have_http_status(:forbidden)
        expect(MultiAccounts::RefreshService).not_to have_received(:new)
      end
    end

    context 'when service raises an error' do
      let(:service_error) { MultiAccounts::RefreshService::Error.new('invalid', status: 401) }

      before do
        allow(service_instance).to receive(:call).and_raise(service_error)
      end

      it 'returns error response with appropriate status' do
        post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: 'refresh-token' }, headers: same_origin_headers

        expect(response).to have_http_status(:unauthorized)
        expect(JSON.parse(response.body)['error']).to eq('invalid')
      end
    end

    context 'when the service refuses an account that is not linked' do
      let(:service_error) do
        MultiAccounts::RefreshService::Error.new('not linked', status: 403, code: MultiAccounts::RefreshService::NOT_LINKED_CODE)
      end

      before { allow(service_instance).to receive(:call).and_raise(service_error) }

      it 'passes the error code on so the client can ask to add the account again' do
        post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: 'refresh-token' }, headers: same_origin_headers

        expect(response).to have_http_status(403)
        expect(response.parsed_body['code']).to eq('multi_account_not_linked')
      end
    end

    context 'when nobody is signed in' do
      before { sign_out(session_user) }

      it 'returns unauthorized without looking at the token' do
        post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: 'refresh-token' }, headers: same_origin_headers

        expect(response).to have_http_status(401)
        expect(response.parsed_body[:code]).to eq('multi_account_sign_in_required')
        expect(MultiAccounts::RefreshService).to_not have_received(:new)
      end
    end

    context 'when the request carries neither Origin nor Sec-Fetch-Site' do
      it 'refuses it' do
        post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: 'refresh-token' }

        expect(response).to have_http_status(403)
        expect(MultiAccounts::RefreshService).to_not have_received(:new)
      end
    end

    context 'when only Sec-Fetch-Site: same-origin is sent' do
      it 'accepts it' do
        post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: 'refresh-token' }, headers: { 'Sec-Fetch-Site' => 'same-origin' }

        expect(response).to_not have_http_status(403)
      end
    end

    context 'when the request carries an opaque origin' do
      it 'refuses it' do
        post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: 'refresh-token' }, headers: { 'Origin' => 'null' }

        expect(response).to have_http_status(403)
        expect(MultiAccounts::RefreshService).to_not have_received(:new)
      end
    end

    context 'when the request comes from another site' do
      it 'refuses it' do
        post '/api/v1/multi_accounts/session/refresh',
             params: { refresh_token: 'refresh-token' },
             headers: { 'Origin' => 'https://evil.example', 'Sec-Fetch-Site' => 'cross-site' }

        expect(response).to have_http_status(403)
        expect(MultiAccounts::RefreshService).to_not have_received(:new)
      end
    end

    context 'when refresh_token is missing' do
      it 'returns bad request' do
        post '/api/v1/multi_accounts/session/refresh', params: {}, headers: same_origin_headers

        expect(response).to have_http_status(:bad_request)
        expect(JSON.parse(response.body)['error']).to eq(I18n.t('multi_accounts.errors.bad_request', locale: :ko))
      end
    end
  end

  describe 'POST /api/v1/multi_accounts/session/refresh with a stored refresh token' do
    let(:user) { Fabricate(:user) }
    let(:multi_account_app) { Doorkeeper::Application.create!(name: 'MultiAccount', redirect_uri: 'https://example.com/callback', scopes: 'read write follow') }
    let(:refresh_token) do
      Fabricate(:access_token, application: multi_account_app, resource_owner_id: user.id, scopes: 'read write follow',
                               expires_in: 10.years.to_i, multi_account: true, purpose: 'multi_account_refresh', long_lived: true)
    end

    before do
      allow(MultiAccountConfig).to receive(:refresh_flow_enabled?).and_return(true)
      sign_in(user)
    end

    it 'hands out a session token that expires shortly' do
      post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: refresh_token.token }, headers: same_origin_headers

      expect(response).to have_http_status(200)

      session_token = Doorkeeper::AccessToken.find_by(token: response.parsed_body[:token])

      expect(session_token.expires_in).to be_present
      expect(session_token.expires_in).to be <= 1.hour.to_i
      expect(response.parsed_body[:expires_at]).to be_present

      travel_to(2.hours.from_now) do
        get '/api/v1/accounts/verify_credentials', headers: { 'Authorization' => "Bearer #{session_token.token}" }

        expect(response).to have_http_status(401)
      end
    end

    context 'when the account has not signed in for a long time' do
      before do
        user.update!(current_sign_in_at: 7.months.ago)
        allow(UserMailer).to receive(:sign_in_token)
      end

      it 'switches without a security code challenge' do
        post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: refresh_token.token }, headers: same_origin_headers

        expect(response).to have_http_status(200)
        expect(UserMailer).to_not have_received(:sign_in_token)
        expect(user.reload.sign_in_token).to be_nil
      end
    end

    context 'when another user who is not linked is signed in' do
      let(:other_user) { Fabricate(:user) }

      before do
        sign_out(user)
        sign_in(other_user)
      end

      it 'refuses to switch and keeps the current session' do
        post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: refresh_token.token }, headers: same_origin_headers

        expect(response).to have_http_status(403)
        expect(response.parsed_body['code']).to eq('multi_account_not_linked')

        get '/api/v1/multi_accounts/links'
        expect(response.parsed_body['account_ids']).to eq([other_user.account_id.to_s])
      end

      it 'switches once the two users are linked' do
        MultiAccountLink.link!(other_user.id, user.id)

        post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: refresh_token.token }, headers: same_origin_headers

        expect(response).to have_http_status(200)
        expect(response.parsed_body.dig('account', 'id')).to eq(user.account_id.to_s)
      end
    end

    context 'when nobody is signed in' do
      before { sign_out(user) }

      it 'refuses to switch' do
        post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: refresh_token.token }, headers: same_origin_headers

        expect(response).to have_http_status(401)
        expect(Doorkeeper::AccessToken.where(purpose: 'multi_account_session')).to be_empty
      end
    end
  end

  describe 'GET /api/v1/multi_accounts/links' do
    let(:user) { Fabricate(:user) }
    let(:linked) { Fabricate(:user) }
    let(:stranger) { Fabricate(:user) }

    it "lists the account ids in the signed-in user's group, including their own" do
      MultiAccountLink.link!(user.id, linked.id)
      sign_in(user)

      get '/api/v1/multi_accounts/links'

      expect(response).to have_http_status(200)
      expect(response.parsed_body['account_ids']).to contain_exactly(user.account_id.to_s, linked.account_id.to_s)
      expect(response.parsed_body['account_ids']).to_not include(stranger.account_id.to_s)
    end

    it 'requires a signed-in user' do
      get '/api/v1/multi_accounts/links'

      expect(response).to have_http_status(401)
    end

    it 'does not accept a revoked bearer token' do
      revoked = Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read', revoked_at: 1.minute.ago)

      get '/api/v1/multi_accounts/links', headers: { 'Authorization' => "Bearer #{revoked.token}" }

      expect(response).to have_http_status(401)
    end
  end

  describe 'POST /api/v1/multi_accounts/refresh_token' do
    let(:user) { Fabricate(:user) }

    let!(:multi_account_app) do
      Doorkeeper::Application.create!(
        name: 'MultiAccount',
        redirect_uri: 'https://example.com/callback',
        scopes: 'read write follow push'
      )
    end

    let!(:web_app) do
      Doorkeeper::Application.create!(
        name: 'Web',
        redirect_uri: 'https://example.com/web',
        scopes: 'read write follow push',
        superapp: true
      )
    end

    let(:session_token) do
      Fabricate(:access_token, application: web_app, resource_owner_id: user.id, scopes: 'read write follow')
    end

    let(:headers) { { 'Authorization' => "Bearer #{session_token.token}" } }

    def long_lived_tokens
      Doorkeeper::AccessToken.long_lived_refresh.not_revoked.where(resource_owner_id: user.id)
    end

    before do
      @original_multi_account_config = Rails.configuration.x.multi_account.dup
      Rails.configuration.x.multi_account[:client_id] = multi_account_app.uid
    end

    after do
      Rails.configuration.x.multi_account = ActiveSupport::HashWithIndifferentAccess.new(@original_multi_account_config)
    end

    context 'without any authentication' do
      it 'returns 401 and mints nothing' do
        post '/api/v1/multi_accounts/refresh_token'

        expect(response).to have_http_status(401)
        expect(long_lived_tokens).to be_empty
      end
    end

    context 'with a third-party application token' do
      let(:third_party_token) do
        Fabricate(:access_token, application: Fabricate(:application), resource_owner_id: user.id, scopes: 'read')
      end

      it 'refuses to mint a long-lived token' do
        post '/api/v1/multi_accounts/refresh_token', headers: { 'Authorization' => "Bearer #{third_party_token.token}" }

        expect(response).to have_http_status(403)
        expect(long_lived_tokens).to be_empty
      end
    end

    context 'with a long-lived refresh token as the bearer' do
      let(:stored_token) do
        Fabricate(:access_token, application: multi_account_app, resource_owner_id: user.id,
                                 multi_account: true, long_lived: true, purpose: 'multi_account_refresh')
      end

      it 'refuses to mint another long-lived token' do
        post '/api/v1/multi_accounts/refresh_token', headers: { 'Authorization' => "Bearer #{stored_token.token}" }

        expect(response).to have_http_status(403)
        expect(long_lived_tokens).to contain_exactly(stored_token)
      end
    end

    context 'with a switch session token as the bearer' do
      let(:switch_token) do
        Fabricate(:access_token, application: multi_account_app, resource_owner_id: user.id,
                                 multi_account: true, purpose: 'multi_account_session')
      end

      it 'mints a long-lived token' do
        post '/api/v1/multi_accounts/refresh_token', headers: { 'Authorization' => "Bearer #{switch_token.token}" }

        expect(response).to have_http_status(200)
      end
    end

    context 'with the web interface session token' do
      it 'mints a token the switcher can actually use' do
        post '/api/v1/multi_accounts/refresh_token', headers: headers

        expect(response).to have_http_status(200)

        minted = Doorkeeper::AccessToken.find_by(token: response.parsed_body[:token])

        expect(minted).to have_attributes(
          application_id: multi_account_app.id,
          resource_owner_id: user.id,
          multi_account: true,
          long_lived: true,
          purpose: 'multi_account_refresh'
        )
        expect(minted.long_lived_refresh?).to be true
        expect(response.parsed_body[:account][:id]).to eq user.account.id.to_s
      end

      it 'mints a separate token for every call so devices do not share one' do
        post '/api/v1/multi_accounts/refresh_token', headers: headers
        first = response.parsed_body[:token]
        post '/api/v1/multi_accounts/refresh_token', headers: headers
        second = response.parsed_body[:token]

        expect(second).to_not eq first

        Doorkeeper::AccessToken.find_by(token: first).revoke

        expect(Doorkeeper::AccessToken.find_by(token: second).revoked_at).to be_nil
      end

      it 'revokes the token the client says it is replacing' do
        post '/api/v1/multi_accounts/refresh_token', headers: headers
        old = response.parsed_body[:token]

        post '/api/v1/multi_accounts/refresh_token', headers: headers, params: { previous_token: old }

        expect(Doorkeeper::AccessToken.find_by(token: old).revoked_at).to be_present
        expect(long_lived_tokens.count).to eq 1
      end

      it "does not revoke somebody else's token passed as previous_token" do
        other = Fabricate(:user)
        foreign = Doorkeeper::AccessToken.create!(
          application: multi_account_app, resource_owner_id: other.id, scopes: 'read',
          expires_in: 10.years.to_i, multi_account: true, purpose: 'multi_account_refresh', long_lived: true
        )

        post '/api/v1/multi_accounts/refresh_token', headers: headers, params: { previous_token: foreign.token }

        expect(response).to have_http_status(200)
        expect(foreign.reload.revoked_at).to be_nil
      end

      it 'does not revoke a web session token passed as previous_token' do
        post '/api/v1/multi_accounts/refresh_token', headers: headers, params: { previous_token: session_token.token }

        expect(session_token.reload.revoked_at).to be_nil
      end

      it 'keeps at most MAX_REFRESH_TOKENS_PER_USER live tokens, dropping the oldest' do
        limit = Api::V1::MultiAccountsController::MAX_REFRESH_TOKENS_PER_USER
        first = nil

        (limit + 2).times do |index|
          post '/api/v1/multi_accounts/refresh_token', headers: headers
          first = response.parsed_body[:token] if index.zero?
        end

        expect(long_lived_tokens.count).to eq limit
        expect(Doorkeeper::AccessToken.find_by(token: first).revoked_at).to be_present
      end

      it 'does not reuse a revoked token' do
        post '/api/v1/multi_accounts/refresh_token', headers: headers
        first = response.parsed_body[:token]
        Doorkeeper::AccessToken.find_by(token: first).revoke

        post '/api/v1/multi_accounts/refresh_token', headers: headers

        expect(response.parsed_body[:token]).to_not eq first
        expect(long_lived_tokens.count).to eq 1
      end

      it 'does not widen the scopes the caller already holds' do
        narrow = Fabricate(:access_token, application: web_app, resource_owner_id: user.id, scopes: 'read')

        post '/api/v1/multi_accounts/refresh_token', headers: { 'Authorization' => "Bearer #{narrow.token}" }

        expect(response.parsed_body[:scope]).to eq 'read'
      end

      it 'does not hand a narrower caller the wider token it already minted' do
        post '/api/v1/multi_accounts/refresh_token', headers: headers
        wide = response.parsed_body[:token]

        narrow = Fabricate(:access_token, application: web_app, resource_owner_id: user.id, scopes: 'read')
        post '/api/v1/multi_accounts/refresh_token', headers: { 'Authorization' => "Bearer #{narrow.token}" }

        expect(response.parsed_body[:token]).to_not eq wide
        expect(response.parsed_body[:scope]).to eq 'read'
      end
    end

    context 'when the multi-account client is not configured' do
      before { Rails.configuration.x.multi_account[:client_id] = nil }

      it 'returns 404 rather than a 500' do
        post '/api/v1/multi_accounts/refresh_token', headers: headers

        expect(response).to have_http_status(404)
      end
    end
  end

  describe 'DELETE /api/v1/multi_accounts/refresh_token' do
    let(:user) { Fabricate(:user) }
    let!(:long_lived) do
      Fabricate(:access_token, resource_owner_id: user.id, multi_account: true, purpose: 'multi_account_refresh', long_lived: true)
    end

    it 'revokes a long-lived refresh token without a session' do
      delete '/api/v1/multi_accounts/refresh_token', params: { refresh_token: long_lived.token }, as: :json

      expect(response).to have_http_status(204)
      expect(long_lived.reload.revoked_at).to be_present
    end

    it 'does not revoke other kinds of tokens and still answers 204' do
      web_token = Fabricate(:access_token, resource_owner_id: user.id)

      delete '/api/v1/multi_accounts/refresh_token', params: { refresh_token: web_token.token }, as: :json

      expect(response).to have_http_status(204)
      expect(web_token.reload.revoked_at).to be_nil
    end

    it 'revokes a legacy token of the multi-account application' do
      multi_account_app = Fabricate(:application)
      original = Rails.configuration.x.multi_account.dup
      Rails.configuration.x.multi_account[:client_id] = multi_account_app.uid
      legacy = Fabricate(:access_token, resource_owner_id: user.id, application: multi_account_app)

      delete '/api/v1/multi_accounts/refresh_token', params: { refresh_token: legacy.token }, as: :json

      expect(response).to have_http_status(204)
      expect(legacy.reload.revoked_at).to be_present
    ensure
      Rails.configuration.x.multi_account = ActiveSupport::HashWithIndifferentAccess.new(original)
    end

    it 'answers 204 for unknown or missing tokens' do
      delete '/api/v1/multi_accounts/refresh_token', params: { refresh_token: 'nope' }, as: :json
      expect(response).to have_http_status(204)

      delete '/api/v1/multi_accounts/refresh_token', params: { refresh_token: ['x'] }, as: :json
      expect(response).to have_http_status(204)

      expect(long_lived.reload.revoked_at).to be_nil
    end

    it 'makes the revoked token unusable for switching' do
      allow(MultiAccountConfig).to receive(:refresh_flow_enabled?).and_return(true)
      delete '/api/v1/multi_accounts/refresh_token', params: { refresh_token: long_lived.token }, as: :json

      sign_in(user)
      post '/api/v1/multi_accounts/session/refresh', params: { refresh_token: long_lived.token }, as: :json, headers: same_origin_headers

      expect(response).to have_http_status(401)
      expect(response.parsed_body['error']).to eq('Refresh token has been revoked')
    end
  end
end
