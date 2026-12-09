# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Preferences' do
  let(:user) { Fabricate(:user) }

  before { sign_in user }

  describe 'old addresses' do
    it 'redirects to the new screens' do
      get '/settings/preferences'
      expect(response).to redirect_to('/settings/display')

      get '/settings/preferences/appearance'
      expect(response).to redirect_to('/settings/display')

      get '/settings/preferences/notifications'
      expect(response).to redirect_to('/settings/notifications')
    end
  end

  describe '/settings/display' do
    it 'renders' do
      get '/settings/display'

      expect(response).to have_http_status(200)
    end

    it 'saves the theme and web settings, then comes back to the same screen' do
      put '/settings/display', params: {
        user: {
          time_zone: 'Asia/Seoul',
          settings_attributes: { theme: 'mastodon-bird-ui-dark', 'web.reduce_motion': '1', 'web.advanced_layout': '1' },
        },
      }

      expect(response).to redirect_to('/settings/display')
      user.reload
      expect(user.time_zone).to eq 'Asia/Seoul'
      expect(user.setting_theme).to eq 'mastodon-bird-ui-dark'
      expect(user.setting_reduce_motion).to be true
      expect(user.setting_advanced_layout).to be true
    end

    it 'flashes the saved message in Korean even when users.locale is en' do
      user.update!(locale: 'en')

      put '/settings/display', params: { user: { time_zone: 'Asia/Seoul' } }

      expect(flash[:notice]).to eq I18n.t('generic.changes_saved_msg', locale: :ko)
    end
  end

  describe '/settings/notifications' do
    it 'renders' do
      get '/settings/notifications'

      expect(response).to have_http_status(200)
    end

    it 'saves admin mail settings on the same form' do
      admin = Fabricate(:admin_user)
      sign_in admin

      put '/settings/notifications', params: { user: { settings_attributes: { 'notification_emails.report': '0' } } }

      expect(response).to redirect_to('/settings/notifications')
      expect(admin.reload.settings['notification_emails.report']).to be false
    end

    it 'flashes the saved message in Korean even when users.locale is en' do
      user.update!(locale: 'en')

      put '/settings/notifications', params: { notification_settings: { sound: '0' } }

      expect(flash[:notice]).to eq I18n.t('generic.changes_saved_msg', locale: :ko)
    end

    it 'shows a Korean alert when a record other than the user fails to save' do
      allow_any_instance_of(Form::NotificationSettings).to receive(:save!).and_raise(ActiveRecord::RecordInvalid.new(Web::Setting.new)) # rubocop:disable RSpec/AnyInstance

      put '/settings/notifications', params: { notification_settings: { sound: '0' } }

      expect(response).to have_http_status(200)
      expect(response.body).to include(I18n.t('settings.save_failed', locale: :ko))
    end
  end
end
