# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'API V1 Announcements' do
  include_context 'with API authentication', oauth_scopes: 'read'

  let!(:announcement) { Fabricate(:announcement) }

  describe 'GET /api/v1/announcements' do
    context 'without token' do
      it 'returns http unprocessable entity' do
        get '/api/v1/announcements'

        expect(response).to have_http_status(422)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    context 'with token' do
      before do
        get '/api/v1/announcements', headers: headers
      end

      it 'returns http success' do
        expect(response).to have_http_status(200)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end
  end

  describe 'GET /api/v1/announcements with status-backed announcements' do
    let(:author) { Fabricate(:account) }
    let(:status) { Fabricate(:status, account: author, visibility: :private, text: '공지 글') }
    let!(:from_status) { Announcement.create!(status: status, text: '공지 글', published: true, published_at: Time.now.utc) }

    it 'shows the announcement to a reader the author has not blocked' do
      get '/api/v1/announcements', headers: headers

      expect(response.parsed_body.pluck(:id)).to include(from_status.id.to_s, announcement.id.to_s)
    end

    it 'hides it from a reader the author blocks, leaving other announcements' do
      author.block!(user.account)

      get '/api/v1/announcements', headers: headers

      expect(response.parsed_body.pluck(:id)).to include(announcement.id.to_s)
      expect(response.parsed_body.pluck(:id)).to_not include(from_status.id.to_s)
    end

    it 'keeps it for a reader who blocked the author' do
      user.account.block!(author)

      get '/api/v1/announcements', headers: headers

      expect(response.parsed_body.pluck(:id)).to include(from_status.id.to_s)
    end
  end

  describe 'POST /api/v1/announcements/:id/dismiss' do
    context 'without token' do
      it 'returns http unauthorized' do
        post "/api/v1/announcements/#{announcement.id}/dismiss"

        expect(response).to have_http_status(401)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    context 'with token' do
      let(:scopes) { 'write:accounts' }

      before do
        post "/api/v1/announcements/#{announcement.id}/dismiss", headers: headers
      end

      it 'dismisses announcement', :aggregate_failures do
        expect(response).to have_http_status(200)
        expect(response.content_type)
          .to start_with('application/json')
        expect(announcement.announcement_mutes.find_by(account: user.account)).to_not be_nil
      end
    end
  end
end
