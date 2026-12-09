# frozen_string_literal: true

require 'rails_helper'

RSpec.describe '/api/web/settings' do
  describe 'PATCH /api/web/settings' do
    let(:user) { Fabricate :user }

    context 'when signed in' do
      before { sign_in(user) }

      it 'updates setting and responds with success' do
        patch '/api/web/settings', params: { data: { 'onboarded' => true } }

        expect(user_web_setting.data)
          .to include('onboarded' => 'true')

        expect(response)
          .to have_http_status(200)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    context 'when a stale tab saves without the web app installed mark' do
      before do
        sign_in(user)
        Web::Setting.create!(user: user, data: { 'pwa' => { 'installedAt' => '2026-12-05T00:00:00.000Z' }, 'onboarded' => true })
      end

      it 'keeps the mark that the installed app wrote' do
        patch '/api/web/settings', params: { data: { 'onboarded' => true, 'home' => { 'shows' => { 'reblog' => false } } } }

        expect(response).to have_http_status(200)
        expect(user_web_setting.data)
          .to include('pwa' => { 'installedAt' => '2026-12-05T00:00:00.000Z' }, 'home' => { 'shows' => { 'reblog' => 'false' } })
      end

      it 'lets a client write a newer mark' do
        patch '/api/web/settings', params: { data: { 'pwa' => { 'installedAt' => '2026-12-06T00:00:00.000Z' } } }

        expect(user_web_setting.data.dig('pwa', 'installedAt')).to eq '2026-12-06T00:00:00.000Z'
      end
    end

    context 'when not signed in' do
      it 'responds with unprocessable and does not modify setting' do
        patch '/api/web/settings', params: { data: { 'onboarded' => true } }

        expect(user_web_setting)
          .to be_nil

        expect(response)
          .to have_http_status(422)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    def user_web_setting
      Web::Setting
        .where(user: user)
        .first
    end
  end
end
