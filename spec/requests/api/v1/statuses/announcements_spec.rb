# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Status announcements' do
  let(:role) { UserRole.find_by(name: 'Moderator') }
  let(:user) { Fabricate(:user, role: role) }
  let(:scopes) { 'write:statuses' }
  let(:token) { Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: scopes) }
  let(:headers) { { 'Authorization' => "Bearer #{token.token}" } }
  let(:status) { Fabricate(:status, account: user.account, visibility: :private, text: '점검 안내') }

  describe 'POST /api/v1/statuses/:status_id/announce' do
    subject { post "/api/v1/statuses/#{status.id}/announce", headers: headers }

    it_behaves_like 'forbidden for wrong scope', 'read read:statuses'

    %w(Owner Admin Moderator).each do |role_name|
      context "when the author is #{role_name}" do
        let(:role) { UserRole.find_by(name: role_name) }

        it 'publishes the status as an announcement', :aggregate_failures do
          expect { subject }.to change(Announcement, :count).by(1)

          expect(response).to have_http_status(200)
          expect(response.parsed_body).to include(id: status.id.to_s, announced: true)

          announcement = Announcement.find_by(status_id: status.id)
          expect(announcement).to have_attributes(published: true, text: '점검 안내')
          expect(PublishScheduledAnnouncementWorker).to have_enqueued_sidekiq_job(announcement.id)
          expect(Admin::ActionLog.where(target: announcement, action: 'create')).to exist
        end
      end
    end

    it 'does not create a second announcement for the same status' do
      AnnounceStatusService.new.call(status)

      expect { subject }.to_not change(Announcement, :count)
      expect(response).to have_http_status(200)
    end

    it 'republishes an announcement an administrator unpublished' do
      announcement = AnnounceStatusService.new.call(status)
      announcement.unpublish!

      subject

      expect(announcement.reload.published).to be true
    end

    context 'when the author has no staff role' do
      let(:role) { nil }

      it 'refuses' do
        expect { subject }.to_not change(Announcement, :count)
        expect(response).to have_http_status(403)
      end
    end

    context 'when the staff role is disabled' do
      before { user.update!(disabled: true) }

      it 'refuses' do
        subject

        expect(response).to_not have_http_status(200)
        expect(Announcement.where(status_id: status.id)).to_not exist
      end
    end

    context 'when the status belongs to somebody else' do
      let(:status) { Fabricate(:status, visibility: :private) }

      before { user.account.follow!(status.account) }

      it 'refuses' do
        expect { subject }.to_not change(Announcement, :count)
        expect(response).to have_http_status(403)
      end
    end

    context 'when the status is a direct message' do
      let(:status) { Fabricate(:status, account: user.account, visibility: :direct) }

      it 'refuses' do
        expect { subject }.to_not change(Announcement, :count)
        expect(response).to have_http_status(403)
      end
    end
  end

  describe 'POST /api/v1/statuses/:status_id/unannounce' do
    subject { post "/api/v1/statuses/#{status.id}/unannounce", headers: headers }

    let!(:announcement) { AnnounceStatusService.new.call(status) }

    it 'removes the announcement and tells open timelines', :aggregate_failures do
      expect { subject }.to change(Announcement, :count).by(-1)

      expect(response).to have_http_status(200)
      expect(response.parsed_body).to include(id: status.id.to_s, announced: false)
      expect(UnpublishAnnouncementWorker).to have_enqueued_sidekiq_job(announcement.id)
    end

    it 'succeeds when the status is not announced' do
      announcement.destroy!

      subject

      expect(response).to have_http_status(200)
    end
  end

  describe 'GET /api/v1/announcements' do
    subject { get '/api/v1/announcements', headers: reader_headers }

    let(:reader) { Fabricate(:user) }
    let(:reader_token) { Fabricate(:accessible_access_token, resource_owner_id: reader.id, scopes: 'read') }
    let(:reader_headers) { { 'Authorization' => "Bearer #{reader_token.token}" } }

    before { AnnounceStatusService.new.call(status) }

    it 'shows the status as an announcement to accounts that do not follow its author', :aggregate_failures do
      subject

      expect(response).to have_http_status(200)
      expect(response.parsed_body.first).to include(
        status_id: status.id.to_s,
        content: include('점검 안내'),
        account: include(id: user.account_id.to_s)
      )
    end

    it 'drops the announcement when the status is deleted' do
      RemoveStatusService.new.call(status)

      subject

      expect(response.parsed_body).to be_empty
      expect(Announcement.where(status_id: status.id)).to_not exist
    end

    it 'hides the announcement while its author is suspended' do
      user.account.suspend!

      subject

      expect(response.parsed_body).to be_empty
    end

    it 'lets those accounts open the status while it is announced' do
      get "/api/v1/statuses/#{status.id}", headers: reader_headers
      expect(response).to have_http_status(200)

      UnannounceStatusService.new.call(status)

      get "/api/v1/statuses/#{status.id}", headers: reader_headers
      expect(response).to have_http_status(404)
    end
  end

  describe 'the announced attribute' do
    def fetch_status_as(viewer, target)
      viewer_token = Fabricate(:accessible_access_token, resource_owner_id: viewer.id, scopes: 'read')
      get "/api/v1/statuses/#{target.id}", headers: { 'Authorization' => "Bearer #{viewer_token.token}" }
      response.parsed_body
    end

    it 'is given to staff on their own statuses' do
      expect(fetch_status_as(user, status)).to include(announced: false)
    end

    it 'is not given to accounts that cannot announce' do
      regular = Fabricate(:user)
      own_status = Fabricate(:status, account: regular.account, visibility: :private)

      expect(fetch_status_as(regular, own_status)).to_not have_key(:announced)
    end
  end
end
