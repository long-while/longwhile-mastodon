# frozen_string_literal: true

require 'rails_helper'

RSpec.describe '/api/web/layout' do
  describe 'PUT /api/web/layout' do
    let(:user) { Fabricate :user }

    context 'when signed in' do
      before { sign_in(user) }

      it 'turns the deck layout on and keeps the other settings' do
        user.settings['web.reduce_motion'] = true
        user.save!

        put '/api/web/layout', params: { advanced_layout: true }, as: :json

        expect(response).to have_http_status(200)
        expect(response.parsed_body).to eq('advanced_layout' => true)
        expect(user.reload.setting_advanced_layout).to be true
        expect(user.settings['web.reduce_motion']).to be true
      end

      it 'turns the deck layout off' do
        user.settings['web.advanced_layout'] = true
        user.save!

        put '/api/web/layout', params: { advanced_layout: false }, as: :json

        expect(response).to have_http_status(200)
        expect(response.parsed_body).to eq('advanced_layout' => false)
        expect(user.reload.setting_advanced_layout).to be false
      end

      it 'accepts the form-encoded strings' do
        put '/api/web/layout', params: { advanced_layout: 'true' }

        expect(response).to have_http_status(200)
        expect(user.reload.setting_advanced_layout).to be true
      end

      it 'rejects a value that is not a boolean without touching the setting' do
        user.settings['web.advanced_layout'] = true
        user.save!

        put '/api/web/layout', params: { advanced_layout: '1' }

        expect(response).to have_http_status(422)
        expect(response.parsed_body['error']).to be_present
        expect(user.reload.setting_advanced_layout).to be true
      end

      it 'rejects a missing value' do
        put '/api/web/layout', params: {}, as: :json

        expect(response).to have_http_status(422)
        expect(user.reload.setting_advanced_layout).to be false
      end
    end

    context 'when not signed in' do
      it 'responds with unprocessable and does not modify the setting' do
        put '/api/web/layout', params: { advanced_layout: true }, as: :json

        expect(response).to have_http_status(422)
        expect(user.reload.setting_advanced_layout).to be false
      end
    end
  end
end
