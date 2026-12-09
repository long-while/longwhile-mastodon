# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Login activities page' do
  let!(:user) { Fabricate :user }
  let!(:login_activity) { Fabricate :login_activity, user: user }

  context 'when signed in' do
    before { sign_in user }

    describe 'Viewing the login activities page' do
      it 'shows the login activity history' do
        visit settings_path

        within('.settings-overview') { click_on I18n.t('settings.account') }
        within('.settings-menu') { click_on I18n.t('settings.login_devices') }

        expect(page)
          .to have_text(browser_description)
          .and have_text(I18n.t("login_activities.authentication_methods.#{login_activity.authentication_method}"))
          .and have_text(login_activity.ip)
          .and have_private_cache_control
      end

      def browser_description
        I18n.t(
          'sessions.description',
          browser: I18n.t("sessions.browsers.#{login_activity.browser}", default: login_activity.browser),
          platform: I18n.t("sessions.platforms.#{login_activity.platform}", default: login_activity.platform)
        )
      end
    end
  end
end
