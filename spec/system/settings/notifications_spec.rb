# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Settings notifications page' do
  let(:user) { Fabricate :user }

  before { sign_in user }

  it 'Views the page' do
    visit settings_notifications_path

    expect(page)
      .to have_private_cache_control
      .and have_title(I18n.t('settings.notifications'))
  end

  it 'Saves an account switch even though the form has no user fields' do
    visit settings_notifications_path

    uncheck I18n.t('notifications.policy_labels.for_not_following')

    expect { click_on submit_button }
      .to change { NotificationPolicy.find_by(account: user.account)&.for_not_following }.to('filter')
    expect(page)
      .to have_title(I18n.t('settings.notifications'))
  end
end
