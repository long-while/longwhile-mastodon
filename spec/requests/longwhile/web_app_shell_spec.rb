# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Web app shell' do
  let(:user) { Fabricate(:user) }

  let(:custom_web_paths) do
    %w(
      /local
      /public
      /pending-mentions
      /messages
      /messages/all
      /messages/123
      /scheduled_statuses
      /notifications
      /search/posts
      /follow_cleanup
    ) + %w(favourites 123/reblogs 123/favourites).map { |tail| "/@#{user.account.username}/#{tail}" }
  end

  def initial_state
    script = Nokogiri::HTML(response.body).at_css('script#initial-state')
    JSON.parse(script.text)
  end

  describe 'loading splash' do
    it 'draws a spinning circle (no app icon) inside the mount point with no inline style tag' do
      user.update!(settings_attributes: { theme: 'mastodon-bird-ui-dark' })
      sign_in user

      get '/home'

      splash = response.parsed_body.at_css('#mastodon .app-splash')
      expect(splash).to be_present
      expect(splash['role']).to eq 'status'
      expect(splash.at_css('img')).to be_nil
      expect(splash.css('svg circle animate').size).to eq 2
      expect(splash.at_css('svg g').element_children.map { |el| el.name.downcase }).to include('animatetransform')
      expect(splash.text.strip).to eq I18n.t('errors.loading', locale: :ko)
      expect(splash['style']).to include "background:#{Themes.color_for('mastodon-bird-ui-dark')}"
    end

    it 'loads the theme stylesheet after the splash so the splash paints before it arrives' do
      sign_in user

      get '/home'

      page = response.parsed_body
      theme = page.css('link[rel=stylesheet]').find { |link| link['href'].include?('mastodon-bird-ui-') }
      expect(theme).to be_present
      expect(page.at_css('head').css('link[rel=stylesheet]')).to_not include(theme)
      expect(page.css('body .app-splash, body link[rel=stylesheet]').first['class']).to eq 'app-splash'
    end

    it 'keeps the theme stylesheet in the head on other pages' do
      get '/auth/sign_in'

      head_links = response.parsed_body.css('head link[rel=stylesheet]').pluck('href')
      expect(head_links).to include(a_string_including('mastodon-bird-ui-'))
    end
  end

  describe 'custom screens' do
    it 'serves the web app on every custom path once signed in' do
      sign_in user

      custom_web_paths.each do |path|
        get path

        expect(response).to have_http_status(200), "#{path} answered #{response.status}"
        expect(response.body).to include('id="initial-state"'), "#{path} did not render the web app"
      end
    end

    context 'when signed out on this non-federating instance' do
      around do |example|
        original = Rails.configuration.x.mastodon.limited_federation_mode
        Rails.configuration.x.mastodon.limited_federation_mode = true
        example.run
      ensure
        Rails.configuration.x.mastodon.limited_federation_mode = original
      end

      it 'sends every custom path to the sign-in form' do
        custom_web_paths.each do |path|
          get path

          expect(response).to redirect_to(new_user_session_path), "#{path} answered #{response.status}"
        end
      end
    end
  end

  describe 'initial state' do
    before { sign_in user }

    it 'carries the scheduled post limits the composer validates against' do
      get '/home'

      expect(initial_state['meta']).to include(
        'scheduled_status_minimum_offset' => ScheduledStatus::MINIMUM_OFFSET.to_i,
        'scheduled_status_total_limit' => ScheduledStatus::TOTAL_LIMIT,
        'scheduled_status_daily_limit' => ScheduledStatus::DAILY_LIMIT
      )
    end

    it 'follows the DM chat flag' do
      allow(Mastodon::DmChat).to receive(:enabled?).and_return(true)
      get '/home'
      expect(initial_state['meta']).to include('dm_chat_enabled' => true)

      allow(Mastodon::DmChat).to receive(:enabled?).and_return(false)
      get '/home'
      expect(initial_state['meta']).to include('dm_chat_enabled' => false)
    end

    it "carries the user's layout choice in meta" do
      user.update!(settings_attributes: { 'web.advanced_layout': true })

      get '/home'

      expect(initial_state['meta']).to include('advanced_layout' => true)
    end

    it 'carries the role permissions as a string' do
      get '/home'

      expect(initial_state.dig('role', 'permissions')).to be_a(String)
    end
  end

  describe 'theme' do
    it 'offers the bird-ui themes' do
      expect(Themes.instance.names).to include('mastodon-bird-ui-light', 'mastodon-bird-ui-dark')
    end

    it 'defaults to the instance theme' do
      sign_in user

      get '/home'

      expect(Setting.theme).to eq 'mastodon-bird-ui-light'
      expect(response.body).to match(/<link[^>]+mastodon-bird-ui-light[^>]+\.css/)
    end

    it "uses the user's chosen theme" do
      user.update!(settings_attributes: { theme: 'mastodon-bird-ui-dark' })
      sign_in user

      get '/home'

      expect(response.body).to match(/<link[^>]+mastodon-bird-ui-dark[^>]+\.css/)
      expect(response.body).to_not match(/<link[^>]+mastodon-bird-ui-light[^>]+\.css/)
    end
  end
end
