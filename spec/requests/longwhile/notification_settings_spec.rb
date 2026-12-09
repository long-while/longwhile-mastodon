# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Notification settings' do
  let(:user) { Fabricate(:user) }

  before { sign_in user }

  def submit(**values)
    put '/settings/notifications', params: { notification_settings: values.transform_values { |v| v ? '1' : '0' } }
  end

  def checkbox(field)
    response.parsed_body.at_css("input[type=checkbox][name='notification_settings[#{field}]']")
  end

  def web_settings_data
    Web::Setting.find_by(user: user)&.data || {}
  end

  def policy
    NotificationPolicy.find_or_initialize_by(account: user.account)
  end

  describe 'GET /settings/notifications' do
    it 'shows the sections in the requested order with the requested wording' do
      get '/settings/notifications'

      expect(response).to have_http_status(200)
      body = response.parsed_body.at_css('form#edit_notification').text.squish
      expected = [
        '알림음', '웹에 접속해 있는 동안 알림음 듣기',
        '다음 계정의 알림', '한참 에디션은 폐쇄형 서버로, 타인이 가입할 일이 없으므로 모두 ON으로 유지하는 것을 권장합니다.',
        '내가 팔로우하지 않는 계정', '나를 팔로우하지 않는 계정', '새 계정',
        '푸시 알림', '데스크탑 푸시 알림 켜기', '앱을 보고 있는 동안에는 푸시 알림을 띄우지 않기'
      ]
      positions = expected.map { |text| body.index(text) }

      expect(positions).to all(be_present)
      expect(positions).to eq positions.sort
    end

    it 'does not expose the other two policies, the old select boxes or the old column hint' do
      get '/settings/notifications'

      expect(response.body)
        .to not_include('for_private_mentions')
        .and not_include('for_limited_accounts')
        .and not_include('따로 모으기')
        .and not_include('톱니바퀴')
      expect(response.parsed_body.css('form#edit_notification select')).to be_empty
    end

    it 'renders both push labels so the script can pick the web app one' do
      get '/settings/notifications'

      toggle = response.parsed_body.at_css('.lw-push-toggle')
      expect(toggle.at_css('.lw-push-toggle__label--desktop').text).to eq '데스크탑 푸시 알림 켜기'
      expect(toggle.at_css('.lw-push-toggle__label--webapp').text).to eq '웹앱 푸시 알림 켜기'
      expect(toggle.at_css('.lw-push-toggle__label--webapp')).to have_attribute('hidden')
      expect(toggle.at_css('input[type=checkbox]')['name']).to be_nil
      settings = response.parsed_body.at_css('.lw-push-settings')
      expect(JSON.parse(settings['data-alert-types'])).to include('mention', 'follow')
      expect(JSON.parse(settings['data-messages'])).to include('ios_tab' => a_string_including('홈 화면에 추가한 웹앱'))
      expect(response.body).to_not include('이 설정과 관계없이 항상 알림이 뜹니다')
    end

    it 'tells the push switch which subscription this session already has' do
      get '/settings/notifications'
      session_activation = user.session_activations.last
      subscription = Fabricate(:web_push_subscription, user: user, session_activation: session_activation)
      session_activation.update!(web_push_subscription: subscription)

      get '/settings/notifications'

      settings = response.parsed_body.at_css('.lw-push-settings')
      expect(settings['data-server-endpoint']).to eq subscription.endpoint
      expect(settings['data-subscription-id']).to eq subscription.id.to_s
    end

    it 'lists the per-type push switches between the push switch and the suppress switch' do
      get '/settings/notifications'

      page = response.parsed_body
      labels = page.css('.lw-push-alerts .label_input > label').map(&:text)
      expect(labels).to eq ['멘션·DM', '공지', '새 팔로워', '새 팔로우 요청']
      expect(page.css('.lw-push-alerts input[data-alert-type]').pluck('name')).to all(be_nil)
      expect(page.at_css('.lw-push-alerts__hint')).to be_nil
      expect(JSON.parse(page.at_css('.lw-push-settings')['data-messages'])).to_not have_key('off')

      text = page.at_css('form#edit_notification').text
      expect(text.index('데스크탑 푸시 알림 켜기')).to be < text.index('멘션·DM')
      expect(text.index('새 팔로우 요청')).to be < text.index('앱을 보고 있는 동안에는 푸시 알림을 띄우지 않기')
    end

    it 'offers staff the same kinds, since the web app does not push staff notifications' do
      sign_in Fabricate(:admin_user)
      get '/settings/notifications'

      types = response.parsed_body.css('.lw-push-alerts input[data-alert-type]').pluck('data-alert-type')
      expect(types).to eq %w(mention announcement follow follow_request)
    end

    it 'passes the server alerts of this session and the default-on kinds' do
      get '/settings/notifications'
      session_activation = user.session_activations.last
      subscription = Fabricate(:web_push_subscription, user: user, session_activation: session_activation, data: { 'policy' => 'all', 'alerts' => { 'mention' => 'true', 'follow' => 'false' } })
      session_activation.update!(web_push_subscription: subscription)

      get '/settings/notifications'

      settings = response.parsed_body.at_css('.lw-push-settings')
      expect(JSON.parse(settings['data-server-alerts'])).to eq('mention' => true, 'follow' => false)
      expect(JSON.parse(settings['data-default-on-alerts'])).to eq %w(announcement)
    end

    it 'shows every switch ON for a new account' do
      get '/settings/notifications'

      %i(sound for_not_following for_not_followers for_new_accounts suppress_push_while_active).each do |field|
        expect(checkbox(field)['checked']).to be_present, "#{field} should be ON"
      end
    end

    it 'keeps the admin mail block for admins only, at the bottom' do
      get '/settings/notifications'
      expect(response.parsed_body.at_css('form#edit_notification').text).to_not include('관리자 이메일 알림')

      sign_in Fabricate(:admin_user)
      get '/settings/notifications'

      text = response.parsed_body.at_css('form#edit_notification').text
      expect(text.index('관리자 이메일 알림')).to be > text.index('앱을 보고 있는 동안에는 푸시 알림을 띄우지 않기')
    end
  end

  describe 'the account switches' do
    it 'turns OFF into filter, so filtered notifications stay in the requests inbox' do
      submit(for_not_following: false, for_not_followers: false, for_new_accounts: false)

      expect(response).to redirect_to('/settings/notifications')
      expect(policy).to have_attributes(for_not_following: 'filter', for_not_followers: 'filter', for_new_accounts: 'filter')
    end

    it 'turns ON into accept' do
      NotificationPolicy.create!(account: user.account, for_not_following: 'filter', for_not_followers: 'filter', for_new_accounts: 'filter')

      submit(for_not_following: true, for_not_followers: true, for_new_accounts: true)

      expect(policy.reload).to have_attributes(for_not_following: 'accept', for_not_followers: 'accept', for_new_accounts: 'accept')
    end

    it 'shows drop as OFF and keeps it when the switch comes back unchanged' do
      NotificationPolicy.create!(account: user.account, for_not_following: 'drop')

      get '/settings/notifications'
      expect(checkbox(:for_not_following)['checked']).to be_nil

      submit(for_not_following: false, for_not_followers: true, for_new_accounts: true)

      expect(policy.reload.for_not_following).to eq 'drop'
    end

    it 'replaces drop with accept when the user turns it ON' do
      NotificationPolicy.create!(account: user.account, for_not_following: 'drop')

      submit(for_not_following: true)

      expect(policy.reload.for_not_following).to eq 'accept'
    end

    it 'leaves the two hidden policies alone' do
      NotificationPolicy.create!(account: user.account, for_private_mentions: 'accept', for_limited_accounts: 'drop')

      submit(for_not_following: false)

      expect(policy.reload).to have_attributes(for_private_mentions: 'accept', for_limited_accounts: 'drop')
    end

    it 'saves with no user fields at all (regular users have none on this form)' do
      submit(for_new_accounts: false)

      expect(response).to redirect_to('/settings/notifications')
      expect(policy.for_new_accounts).to eq 'filter'
    end
  end

  describe 'the sound switch' do
    it 'turns every notification sound off and back on in the web app settings' do
      submit(sound: false)

      sounds = web_settings_data.dig('notifications', 'sounds')
      expect(sounds.keys).to include('mention', 'follow', 'favourite', 'admin.report')
      expect(sounds.values).to all(be false)

      get '/settings/notifications'
      expect(checkbox(:sound)['checked']).to be_nil

      submit(sound: true)
      expect(web_settings_data.dig('notifications', 'sounds').values).to all(be true)
    end

    it 'shows ON while some sounds are on and does not touch them when left ON' do
      Web::Setting.create!(user: user, data: { 'notifications' => { 'sounds' => { 'mention' => true, 'follow' => false } }, 'columns' => [] })

      get '/settings/notifications'
      expect(checkbox(:sound)['checked']).to be_present

      submit(sound: true)

      data = web_settings_data
      expect(data.dig('notifications', 'sounds')).to eq('mention' => true, 'follow' => false)
      expect(data['columns']).to eq []
    end

    it 'keeps the rest of the web app settings when it writes the sounds' do
      Web::Setting.create!(user: user, data: { 'notifications' => { 'showUnread' => false }, 'home' => { 'shows' => { 'reblog' => false } } })

      submit(sound: false)

      data = web_settings_data
      expect(data.dig('notifications', 'showUnread')).to be false
      expect(data.dig('home', 'shows', 'reblog')).to be false
    end
  end

  describe 'the "do not show push while viewing" switch' do
    it 'is ON by default and saves OFF into the web app settings' do
      submit(suppress_push_while_active: false)

      expect(web_settings_data.dig('notifications', 'suppressPushWhileActive')).to be false

      get '/settings/notifications'
      expect(checkbox(:suppress_push_while_active)['checked']).to be_nil
    end

    it 'reaches the web app through the initial state' do
      submit(suppress_push_while_active: false)

      get '/home'

      state = JSON.parse(response.parsed_body.at_css('script#initial-state').text)
      expect(state.dig('settings', 'notifications', 'suppressPushWhileActive')).to be false
    end
  end

  describe 'a web app tab opened before the change (PUT /api/web/settings)' do
    def stale_tab_payload(**notifications)
      { data: { 'onboarded' => true, 'notifications' => { 'sounds' => { 'mention' => true }, 'suppressPushWhileActive' => true, 'showUnread' => false }.merge(notifications) } }
    end

    it 'does not bring back the sound and push values this screen changed' do
      submit(sound: false, suppress_push_while_active: false)

      put '/api/web/settings', params: stale_tab_payload, as: :json

      expect(response).to have_http_status(200)
      notifications = web_settings_data['notifications']
      expect(notifications['sounds'].values).to all(be false)
      expect(notifications['suppressPushWhileActive']).to be false
      expect(notifications['showUnread']).to be false
      expect(web_settings_data['onboarded']).to be true
    end

    it 'accepts the values from a tab that loaded after the change' do
      submit(sound: false)
      revision = web_settings_data.dig('notifications', 'settingsPageRevision')
      expect(revision).to be_positive

      put '/api/web/settings', params: stale_tab_payload('settingsPageRevision' => revision), as: :json

      expect(web_settings_data.dig('notifications', 'sounds')).to eq('mention' => true)
      expect(web_settings_data.dig('notifications', 'suppressPushWhileActive')).to be true
    end

    it 'behaves like upstream when this screen never wrote anything' do
      put '/api/web/settings', params: stale_tab_payload, as: :json

      expect(web_settings_data.dig('notifications', 'sounds')).to eq('mention' => true)
    end

    it 'sends the revision to the web app in the initial state' do
      submit(suppress_push_while_active: false)

      get '/home'

      state = JSON.parse(response.parsed_body.at_css('script#initial-state').text)
      expect(state.dig('settings', 'notifications', 'settingsPageRevision')).to eq web_settings_data.dig('notifications', 'settingsPageRevision')
    end
  end

  describe 'DELETE /api/web/push_subscriptions/current' do
    it "deletes this session's subscription only" do
      get '/settings/notifications'
      session_activation = user.session_activations.last
      mine = Fabricate(:web_push_subscription, user: user, session_activation: session_activation)
      session_activation.update!(web_push_subscription: mine)
      other = Fabricate(:web_push_subscription, user: user)

      delete '/api/web/push_subscriptions/current'

      expect(response).to have_http_status(200)
      expect(Web::PushSubscription.exists?(mine.id)).to be false
      expect(Web::PushSubscription.exists?(other.id)).to be true
      expect(session_activation.reload.web_push_subscription).to be_nil
    end

    it 'is a no-op when the session has no subscription' do
      delete '/api/web/push_subscriptions/current'

      expect(response).to have_http_status(200)
    end

    context 'when CSRF protection is on' do
      around do |example|
        old = ActionController::Base.allow_forgery_protection
        ActionController::Base.allow_forgery_protection = true
        example.run
      ensure
        ActionController::Base.allow_forgery_protection = old
      end

      it 'refuses a request without the token' do
        delete '/api/web/push_subscriptions/current'

        expect(response).to have_http_status(422)
      end
    end
  end
end
