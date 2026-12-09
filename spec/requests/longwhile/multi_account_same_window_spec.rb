# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Multi-account add in the same window' do
  let(:same_origin_headers) { { 'Origin' => "https://#{Rails.configuration.x.local_domain}" } }
  let(:password) { 'same-window-password-1234' }
  let(:main_user) { Fabricate(:user, password: password) }
  let(:second_user) { Fabricate(:user, password: password) }
  let(:same_site_headers) { { 'Sec-Fetch-Site' => 'same-origin' } }
  let(:cross_site_headers) { { 'Sec-Fetch-Site' => 'cross-site' } }

  let!(:application) do
    Doorkeeper::Application.create!(name: 'MultiAccount', redirect_uri: 'https://cb.example.com/multi_accounts/callback', scopes: 'read write follow push')
  end

  around do |example|
    original = Rails.configuration.x.multi_account.dup
    Rails.configuration.x.multi_account[:client_id]    = application.uid
    Rails.configuration.x.multi_account[:redirect_uri] = application.redirect_uri
    example.run
  ensure
    Rails.configuration.x.multi_account = ActiveSupport::HashWithIndifferentAccess.new(original)
  end

  def start(mode: 'redirect')
    get '/multi_accounts/entry', params: { mode: mode }, headers: same_site_headers
    response.parsed_body
  end

  def grant_for(user, **attributes)
    Fabricate(:access_grant, application: application, resource_owner_id: user.id, redirect_uri: application.redirect_uri, scopes: 'read write follow push', **attributes)
  end

  def reach_login_screen(entry)
    get entry[:authorize_url]
    expect(response).to redirect_to(new_user_session_path)
  end

  def sign_in_and_authorize(entry, user)
    post user_session_path, params: { user: { email: user.email, password: password } }
    get response.location
    post '/oauth/authorize', params: { client_id: application.uid, redirect_uri: application.redirect_uri, response_type: 'code', scope: 'read write follow push', state: entry[:state] }
    Rack::Utils.parse_query(URI(response.location).query)['code']
  end

  def consume_without_code(entry)
    post '/api/v1/multi_accounts/consume', params: { payload: { state: entry[:state], nonce: entry[:nonce] } }
  end

  def signed_in_user
    get '/settings/profile'
    controller.current_user
  end

  describe 'GET /multi_accounts/entry' do
    before { sign_in main_user }

    it 'remembers the mode in the state and binds the flow to this browser' do
      entry = start

      expect(entry[:mode]).to eq 'redirect'
      expect(MultiAccounts::StateStore.fetch(entry[:state])).to include(mode: 'redirect', user_id: main_user.id)
      expect(session[MultiAccounts::StateStore::SESSION_BINDING_KEY]).to eq entry[:state]
    end

    it 'refuses a cross-site request and keeps the flow that is in progress' do
      entry = start

      get '/multi_accounts/entry', params: { mode: 'redirect' }, headers: cross_site_headers

      expect(response).to have_http_status(403)
      expect(session[MultiAccounts::StateStore::SESSION_BINDING_KEY]).to eq entry[:state]
    end

    it 'refuses a request that says nothing about where it came from' do
      get '/multi_accounts/entry', params: { mode: 'redirect' }

      expect(response).to have_http_status(403)
    end

    it 'accepts a same-origin Referer from a browser without Sec-Fetch-Site' do
      get '/multi_accounts/entry', params: { mode: 'redirect' }, headers: { 'Referer' => "https://#{Rails.configuration.x.local_domain}/home" }

      expect(response).to have_http_status(200)
    end

    it 'falls back to the popup mode for anything else' do
      entry = start(mode: 'something')

      expect(MultiAccounts::StateStore.fetch(entry[:state])[:mode]).to eq 'popup'
    end
  end

  describe 'the callback' do
    before { sign_in main_user }

    it 'records the code and sends the app home without drawing the page' do
      entry = start
      reach_login_screen(entry)
      code = sign_in_and_authorize(entry, second_user)

      get '/multi_accounts/callback', params: { state: entry[:state], code: code }

      expect(response).to redirect_to('/home')
      expect(MultiAccounts::StateStore.fetch(entry[:state])[:callback_code]).to eq code
      expect(session[MultiAccounts::StateStore::SESSION_BINDING_KEY]).to be_nil
    end

    it 'refuses a code from a browser that did not start the flow' do
      MultiAccounts::StateStore.store!(state: 'victim', nonce: 'n', user_id: main_user.id, redirect_uri: application.redirect_uri, mode: 'redirect')

      get '/multi_accounts/callback', params: { state: 'victim', code: 'foreign-code' }

      expect(response).to have_http_status(400)
      expect(MultiAccounts::StateStore.fetch('victim')[:callback_code]).to be_nil
    end

    it 'does not record a code that was issued to somebody else' do
      entry = start
      foreign = grant_for(second_user)

      get '/multi_accounts/callback', params: { state: entry[:state], code: foreign.token }

      expect(response).to have_http_status(400)
      expect(MultiAccounts::StateStore.fetch(entry[:state])[:callback_code]).to be_nil
    end

    it 'does not record an expired code' do
      entry = start
      expired = grant_for(main_user, expires_in: 60)

      travel 2.minutes do
        get '/multi_accounts/callback', params: { state: entry[:state], code: expired.token }
      end

      expect(MultiAccounts::StateStore.fetch(entry[:state])[:callback_code]).to be_nil
    end

    it 'does not record a code from another application' do
      entry = start
      other = Fabricate(:access_grant, resource_owner_id: main_user.id)

      get '/multi_accounts/callback', params: { state: entry[:state], code: other.token }

      expect(MultiAccounts::StateStore.fetch(entry[:state])[:callback_code]).to be_nil
    end

    it 'sends a refused consent to the page that restores the original account' do
      entry = start

      get '/multi_accounts/callback', params: { state: entry[:state], error: 'access_denied' }

      expect(response).to redirect_to('/multi_accounts/return')
    end

    it 'still draws the popup page, now with the BroadcastChannel fallback, in the popup mode' do
      entry = start(mode: 'popup')
      code = grant_for(main_user).token

      get '/multi_accounts/callback', params: { state: entry[:state], code: code }

      expect(response).to have_http_status(200)
      expect(response.body).to include('window.opener')
      expect(response.body).to include("else if (true && typeof window.BroadcastChannel === 'function')")
      expect(MultiAccounts::StateStore.fetch(entry[:state])[:callback_code]).to eq code
    end

    it 'does not broadcast for a popup that this browser did not start' do
      MultiAccounts::StateStore.store!(state: 'loose', nonce: 'n', user_id: main_user.id, redirect_uri: application.redirect_uri)

      get '/multi_accounts/callback', params: { state: 'loose', code: 'c' }

      expect(response).to have_http_status(200)
      expect(response.body).to include("else if (false && typeof window.BroadcastChannel === 'function')")
    end
  end

  describe 'consume without a code' do
    before { sign_in main_user }

    it 'answers 409 and keeps the state while the callback has not come' do
      entry = start

      consume_without_code(entry)

      expect(response).to have_http_status(409)
      expect(response.parsed_body[:code]).to eq 'multi_account_callback_pending'
      expect(MultiAccounts::StateStore.fetch(entry[:state])).to be_present
    end

    it 'refuses a recorded code that belongs to somebody other than the signed-in user' do
      entry = start
      foreign = grant_for(second_user)
      MultiAccounts::StateStore.record_callback!(entry[:state], foreign.token)

      consume_without_code(entry)

      expect(response).to have_http_status(401)
      expect(MultiAccountLink.linked?(main_user.id, second_user.id)).to be false
    end

    it 'refuses a recorded code that has expired' do
      entry = start
      expired = grant_for(main_user, expires_in: 60)
      MultiAccounts::StateStore.record_callback!(entry[:state], expired.token)

      travel 2.minutes do
        consume_without_code(entry)
      end

      expect(response).to have_http_status(401)
    end

    it 'does not tell a wrong nonce whether the callback has come' do
      entry = start

      post '/api/v1/multi_accounts/consume', params: { payload: { state: entry[:state], nonce: 'guess' } }

      expect(response).to have_http_status(401)
    end

    it 'finishes with the recorded code, links the accounts and can be used only once' do
      entry = start
      reach_login_screen(entry)
      code = sign_in_and_authorize(entry, second_user)
      get '/multi_accounts/callback', params: { state: entry[:state], code: code }

      consume_without_code(entry)

      expect(response).to have_http_status(200)
      expect(response.parsed_body.dig(:account, :id)).to eq second_user.account_id.to_s
      expect(MultiAccountLink.linked?(main_user.id, second_user.id)).to be true

      consume_without_code(entry)
      expect(response).to have_http_status(401)
    end
  end

  describe 'stopping on the login screen' do
    before { sign_in main_user }

    it 'offers a way back on the login screen of the same-window flow only' do
      entry = start
      reach_login_screen(entry)

      get new_user_session_path

      expect(response.body).to include('/multi_accounts/return')
    end

    it 'does not offer it to the popup flow, which can simply be closed' do
      entry = start(mode: 'popup')
      reach_login_screen(entry)

      get new_user_session_path

      expect(response.body).to_not include('/multi_accounts/return')
    end

    it 'stops offering it once the flow is older than the state TTL' do
      entry = start
      reach_login_screen(entry)

      travel MultiAccounts::StateStore::TTL + 1.minute do
        get new_user_session_path
      end

      expect(response.body).to_not include('/multi_accounts/return')
    end

    it 'clears the leftovers so the next sign-in goes home, and restores the original account' do
      entry = start
      reach_login_screen(entry)

      get '/multi_accounts/return', headers: same_site_headers

      expect(response).to have_http_status(200)
      expect(response.body.scan('<html').size).to eq 1
      expect(response.body).to include("PENDING_KEY = 'MA_PENDING_ADD'")
      expect(response.body).to include("TTL_MS = #{MultiAccounts::StateStore::RESTORE_TTL.in_milliseconds.to_i}")
      expect(session[:multi_account_return_to]).to be_nil
      expect(session[:user_return_to]).to be_nil

      post '/multi_accounts/session/restore', params: { payload: { state: entry[:state], nonce: entry[:nonce] } }, headers: same_origin_headers

      expect(response).to have_http_status(200)
      expect(signed_in_user).to eq main_user
    end

    it 'leaves the flow alone when the page is opened from another site' do
      entry = start
      reach_login_screen(entry)

      get '/multi_accounts/return', headers: cross_site_headers

      expect(response).to have_http_status(200)
      expect(session[:multi_account_return_to]).to be_present
      expect(session[:user_return_to]).to be_present
    end

    it 'restores the original account only within the restore window' do
      entry = start
      reach_login_screen(entry)

      travel MultiAccounts::StateStore::RESTORE_TTL + 1.minute do
        post '/multi_accounts/session/restore', params: { payload: { state: entry[:state], nonce: entry[:nonce] } }, headers: same_origin_headers
      end

      expect(response).to have_http_status(401)
      get '/settings/profile'
      expect(response).to redirect_to(new_user_session_path)
    end

    it 'restores the user who started the flow, not whoever is signed in now' do
      entry = start
      reach_login_screen(entry)
      sign_in second_user

      post '/multi_accounts/session/restore', params: { payload: { state: entry[:state], nonce: entry[:nonce] } }, headers: same_origin_headers

      expect(response).to have_http_status(200)
      expect(signed_in_user).to eq main_user
    end

    it 'sends a plain sign-in home even without the restore' do
      entry = start
      reach_login_screen(entry)
      get '/multi_accounts/return', headers: same_site_headers

      post user_session_path, params: { user: { email: main_user.email, password: password } }

      expect(response).to redirect_to(root_path)
    end
  end

  it 'clears the leftovers when the session is restored' do
    sign_in main_user
    entry = start(mode: 'popup')
    reach_login_screen(entry)
    expect(session[:multi_account_return_to]).to be_present

    post '/multi_accounts/session/restore', params: { payload: { state: entry[:state], nonce: entry[:nonce] } }, headers: same_origin_headers

    expect(response).to have_http_status(200)
    expect(session[:multi_account_return_to]).to be_nil
    expect(session[:multi_account_return_to_at]).to be_nil
    expect(session[:user_return_to]).to be_nil
  end

  describe MultiAccounts::StateStore do
    it 'keeps the first recorded code and says which write won' do
      described_class.store!(state: 's', nonce: 'n', user_id: 1, redirect_uri: 'x')

      expect(described_class.record_callback!('s', 'first')).to be true
      expect(described_class.record_callback!('s', 'second')).to be false

      expect(described_class.fetch('s')[:callback_code]).to eq 'first'
    end

    it 'does not let a racing writer overwrite the first code' do
      described_class.store!(state: 's', nonce: 'n', user_id: 1, redirect_uri: 'x')
      redis = described_class.send(:redis)
      allow(redis).to receive(:set).and_wrap_original do |original, *args, **kwargs|
        original.call("#{described_class::KEY_PREFIX}s:code", 'racer', nx: true, ex: 60)
        original.call(*args, **kwargs)
      end

      expect(described_class.record_callback!('s', 'mine')).to be false
      expect(described_class.fetch('s')[:callback_code]).to eq 'racer'
    end

    it 'does not resurrect an expired state' do
      expect(described_class.record_callback!('missing', 'code')).to be_nil
      expect(described_class.fetch('missing')).to be_nil
    end

    it 'forgets the recorded code along with the state' do
      described_class.store!(state: 's', nonce: 'n', user_id: 1, redirect_uri: 'x')
      described_class.record_callback!('s', 'code')

      described_class.consume!('s', 'n')

      expect(described_class.send(:redis).exists?("#{described_class::KEY_PREFIX}s:code")).to be false
    end

    it 'hands the recorded code to the consumer' do
      described_class.store!(state: 's', nonce: 'n', user_id: 1, redirect_uri: 'x')
      described_class.record_callback!('s', 'code')

      expect(described_class.consume!('s', 'n')[:callback_code]).to eq 'code'
    end

    it 'lets only one of two racing consumers through' do
      described_class.store!(state: 's', nonce: 'n', user_id: 1, redirect_uri: 'x')
      redis = described_class.send(:redis)
      allow(redis).to receive(:getdel).and_wrap_original do |original, *args|
        redis.del("#{described_class::KEY_PREFIX}s")
        original.call(*args)
      end

      expect { described_class.consume!('s', 'n') }.to raise_error(described_class::InvalidStateError)
    end
  end
end
