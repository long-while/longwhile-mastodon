# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Settings embedded in the web app' do
  let(:user) { Fabricate(:user) }

  before { sign_in user }

  it 'serves the web app shell for the in-app settings route' do
    get '/config/settings/profile'

    expect(response).to have_http_status(200)
    expect(response.parsed_body.at_css('#mastodon')).to be_present
  end

  it 'lets only the same origin frame the settings pages' do
    get settings_profile_path

    expect(response.headers['Content-Security-Policy']).to include("frame-ancestors 'self'")
  end

  it 'asks before logging out and draws no chevron on that row' do
    get settings_profile_path

    link = response.parsed_body.at_css('.settings-overview__item--danger a[data-method="delete"]')
    expect(link['data-confirm']).to eq(I18n.t('settings.menu.logout_confirm', locale: :ko))
    expect(link.at_css('.settings-chevron')).to be_nil
  end

  context 'when the page is loaded inside a frame' do
    before { get settings_profile_path, headers: { 'Sec-Fetch-Dest' => 'iframe' } }

    it 'marks the body and drops the back-to-app link' do
      body = response.parsed_body

      expect(body.at_css('body.settings-embedded')).to be_present
      expect(body.at_css('.settings-list__back')).to be_nil
    end

    it 'opens rows that leave the settings in the outer window' do
      link = response.parsed_body.at_css(%(.settings-overview a[href$="/follow_cleanup"]))

      expect(link&.[]('target')).to eq('_top')
    end
  end

  context 'when the page is opened directly' do
    before { get settings_profile_path }

    it 'keeps the full-page layout' do
      body = response.parsed_body

      expect(body.at_css('body.settings-embedded')).to be_nil
      expect(body.at_css('.settings-list__back')).to be_present
    end
  end
end
