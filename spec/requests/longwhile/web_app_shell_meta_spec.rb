# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Web app shell' do
  describe 'GET /manifest' do
    def manifest
      get '/manifest'
      response.parsed_body
    end

    it 'does not point Android at the official Mastodon app instead of this web app' do
      expect(manifest)
        .to include(prefer_related_applications: false)
        .and not_include(:related_applications)
    end

    it 'is Korean, with Korean shortcut names' do
      body = manifest

      expect(body[:lang]).to eq 'ko'
      expect(body[:shortcuts].pluck(:name)).to include('새 게시물', '알림')
      expect(body[:shortcuts].pluck(:name)).to all(match(/\p{Hangul}/))
    end

    it 'lists the chat shortcut only when DM chat is on' do
      allow(Mastodon::DmChat).to receive(:enabled?).and_return(false)
      expect(manifest[:shortcuts].pluck(:url)).to_not include('/messages')

      allow(Mastodon::DmChat).to receive(:enabled?).and_return(true)
      expect(manifest[:shortcuts].pluck(:url)).to include('/messages')
    end

    it 'does not mark the icons maskable, since none of them has the safe-zone padding' do
      expect(manifest[:icons].pluck(:purpose)).to all(eq('any'))
    end

    describe 'short_name' do
      it 'falls back to the server name' do
        Setting.site_title = '한참'

        expect(manifest[:short_name]).to eq '한참'
      end

      it 'uses the separate app name instead of truncating a long server name' do
        Setting.site_title = '아주 길고 긴 우리 커뮤니티 서버 이름'
        Setting.site_short_title = '우리 서버'

        body = manifest

        expect(body[:name]).to eq '아주 길고 긴 우리 커뮤니티 서버 이름'
        expect(body[:short_name]).to eq '우리 서버'
      end
    end

    describe 'theme and background colours' do
      it 'is light for the default light bird-ui theme, not dark' do
        Setting.theme = 'mastodon-bird-ui-light'

        expect(manifest).to include(theme_color: Themes::THEME_COLORS[:light], background_color: Themes::THEME_COLORS[:light])
      end

      it 'is dark for a dark theme' do
        Setting.theme = 'mastodon-bird-ui-dark'

        expect(manifest).to include(theme_color: Themes::THEME_COLORS[:dark], background_color: Themes::THEME_COLORS[:dark])
      end

      it 'falls back to the default (dark) theme for an unknown name' do
        Setting.theme = 'no-such-theme-light'

        expect(manifest[:theme_color]).to eq Themes::THEME_COLORS[:dark]
      end
    end
  end

  describe 'iOS home screen meta tags' do
    it 'names the app with the short name and keeps the page below the status bar' do
      Setting.site_short_title = '우리 서버'

      get '/about'

      html = Capybara.string(response.body)
      expect(html).to have_css('meta[name="apple-mobile-web-app-title"][content="우리 서버"]', visible: :all)
      expect(html).to have_css('meta[name="apple-mobile-web-app-status-bar-style"][content="default"]', visible: :all)
      expect(html).to have_css('meta[name="viewport"][content*="viewport-fit=cover"]', visible: :all)
    end
  end

  describe 'e-mailed security code field' do
    let(:password) { 'shell-password-1234' }
    let(:user) { Fabricate(:user, password: password, current_sign_in_at: 100.days.ago) }

    it 'lets iOS offer the code from Mail, without forcing a numeric keypad on an alphanumeric code' do
      post user_session_path, params: { user: { email: user.email, password: password } }

      field = Capybara.string(response.body).find_field('user[sign_in_token_attempt]')

      expect(field[:autocomplete]).to eq 'one-time-code'
      expect(field[:autocapitalize]).to eq 'none'
      expect(field[:inputmode]).to be_nil
    end
  end
end
