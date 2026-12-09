# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Announcement notifications' do
  let!(:announcer) do
    account = Fabricate.build(:account, username: PublicFeed::ANNOUNCEMENT_USERNAME).tap { |record| record.save!(validate: false) }
    Fabricate(:user, account: account).account
  end

  describe 'admin announcements' do
    before { sign_in Fabricate(:admin_user) }

    it 'notifies when created for immediate publication' do
      post admin_announcements_path, params: { announcement: { text: '지금 공지' } }

      expect(NotifyAnnouncementWorker).to have_enqueued_sidekiq_job('Announcement', Announcement.last.id)
    end

    it 'does not notify when created for later' do
      post admin_announcements_path, params: { announcement: { text: '나중 공지', scheduled_at: 1.day.from_now.iso8601 } }

      expect(NotifyAnnouncementWorker).to_not have_enqueued_sidekiq_job
    end

    it 'notifies when published with the button' do
      announcement = Fabricate(:announcement, published: false, scheduled_at: 1.day.from_now)

      post publish_admin_announcement_path(announcement)

      expect(NotifyAnnouncementWorker).to have_enqueued_sidekiq_job('Announcement', announcement.id)
    end

    it 'does not notify again when edited' do
      announcement = Fabricate(:announcement)

      put admin_announcement_path(announcement), params: { announcement: { text: '고친 공지' } }

      expect(NotifyAnnouncementWorker).to_not have_enqueued_sidekiq_job
    end
  end

  describe 'scheduled publication' do
    it 'notifies when the worker publishes a scheduled announcement' do
      announcement = Fabricate(:announcement, published: false, scheduled_at: 1.minute.from_now)

      PublishScheduledAnnouncementWorker.new.perform(announcement.id)

      expect(NotifyAnnouncementWorker).to have_enqueued_sidekiq_job('Announcement', announcement.id)
    end

    it 'does not notify when re-broadcasting an already published announcement' do
      announcement = Fabricate(:announcement)

      PublishScheduledAnnouncementWorker.new.perform(announcement.id)

      expect(NotifyAnnouncementWorker).to_not have_enqueued_sidekiq_job
    end
  end

  describe 'putting a staff post on the board' do
    let(:staff) { Fabricate(:user, role: UserRole.find_by(name: 'Moderator')).account }
    let(:status) { Fabricate(:status, account: staff, visibility: :private, text: '공지에 올린 글') }

    it 'notifies once' do
      announcement = AnnounceStatusService.new.call(status)
      AnnounceStatusService.new.call(status)

      expect(NotifyAnnouncementWorker).to have_enqueued_sidekiq_job('Announcement', announcement.id).once
    end

    it 'does not notify again when the post is edited' do
      AnnounceStatusService.new.call(status)
      Sidekiq::Worker.clear_all

      UpdateStatusService.new.call(status, staff.id, text: '고친 글')

      expect(NotifyAnnouncementWorker).to_not have_enqueued_sidekiq_job
    end

    it 'removes the notifications when taken off the board', :inline_jobs do
      alice = Fabricate(:user).account
      announcement = AnnounceStatusService.new.call(status)
      expect(Notification.where(account: alice, activity: announcement, type: 'announcement')).to exist

      UnannounceStatusService.new.call(status)

      expect(Notification.where(activity_type: 'Announcement', activity_id: announcement.id)).to be_empty
    end
  end

  describe 'posts by the announcement account' do
    it 'does not notify for a new post' do
      PostStatusService.new.call(announcer, text: '새 소식', visibility: 'unlisted')

      expect(NotifyAnnouncementWorker).to_not have_enqueued_sidekiq_job
    end

    it 'notifies once the post is put on the board' do
      status = PostStatusService.new.call(announcer, text: '새 소식', visibility: 'unlisted')

      announcement = AnnounceStatusService.new.call(status)

      expect(NotifyAnnouncementWorker).to have_enqueued_sidekiq_job('Announcement', announcement.id).once
    end

    it 'drops a job queued the old way for a post' do
      status = Fabricate(:status, account: announcer, visibility: :unlisted)

      expect { NotifyAnnouncementWorker.new.perform('Status', status.id) }.to_not change(Notification, :count)
    end

    it 'removes notifications sent the old way when the post is deleted', :inline_jobs do
      alice = Fabricate(:user).account
      status = Fabricate(:status, account: announcer, visibility: :unlisted)
      NotifyService.new.call(alice, :announcement, status)
      expect(Notification.where(account: alice, activity: status, type: 'announcement')).to exist

      RemoveStatusService.new.call(status)

      expect(Notification.where(activity_type: 'Status', activity_id: status.id, type: 'announcement')).to be_empty
    end
  end

  describe 'reading them through the notifications API', :inline_jobs do
    let!(:user) { Fabricate(:user) }
    let(:headers) { { 'Authorization' => "Bearer #{Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read').token}" } }
    let!(:admin_announcement) { Fabricate(:announcement, text: '관리자 공지').tap { |record| AnnouncementNotificationService.new.call(record) } }
    let!(:announcer_post) { Fabricate(:status, account: announcer, visibility: :private, text: '공지 계정 글').tap { |record| NotifyService.new.call(user.account, :announcement, record) } }

    it 'lists both in v2 the way the web UI asks for them' do
      get '/api/v2/notifications', headers: headers, params: { exclude_direct_messages: true }

      expect(response).to have_http_status(200)
      groups = response.parsed_body[:notification_groups].select { |group| group[:type] == 'announcement' }
      expect(groups.pluck(:announcement)).to contain_exactly(
        a_hash_including(id: admin_announcement.id.to_s, content: a_string_including('관리자 공지')),
        a_hash_including(id: nil, content: a_string_including('공지 계정 글'))
      )
      expect(groups.pluck(:status_id).compact).to eq [announcer_post.id.to_s]
      expect(response.parsed_body[:statuses].pluck(:id)).to include(announcer_post.id.to_s)
    end

    it 'lists both in v1' do
      get '/api/v1/notifications', headers: headers

      expect(response).to have_http_status(200)
      expect(response.parsed_body.count { |item| item[:type] == 'announcement' }).to eq 2
    end
  end

  describe 'unpublishing and deleting admin announcements', :inline_jobs do
    before { sign_in Fabricate(:admin_user) }

    let!(:alice) { Fabricate(:user).account }
    let(:announcement) { Fabricate(:announcement).tap { |record| AnnouncementNotificationService.new.call(record) } }

    it 'removes the notifications when unpublished' do
      expect(Notification.where(account: alice, activity: announcement)).to exist

      post unpublish_admin_announcement_path(announcement)

      expect(Notification.where(activity_type: 'Announcement', activity_id: announcement.id)).to be_empty
    end

    it 'removes the notifications when deleted' do
      expect(Notification.where(account: alice, activity: announcement)).to exist

      delete admin_announcement_path(announcement)

      expect(Notification.where(activity_type: 'Announcement', activity_id: announcement.id)).to be_empty
    end
  end

  describe 'after the author blocks the recipient' do
    let(:user) { Fabricate(:user) }
    let(:headers) { { 'Authorization' => "Bearer #{Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read').token}" } }
    let(:staff) { Fabricate(:user, role: UserRole.find_by(name: 'Moderator')).account }
    let(:status) { Fabricate(:status, account: staff, visibility: :private, text: '팔로워 전용 본문') }
    let(:board) { Announcement.create!(status: status, text: Announcement.text_for(status), published: true, published_at: Time.now.utc) }
    let!(:notification) { Fabricate(:notification, account: user.account, activity: board, type: :announcement) }

    before { staff.block!(user.account) }

    it 'leaves the post out of v2' do
      get '/api/v2/notifications', headers: headers

      group = response.parsed_body[:notification_groups].find { |item| item[:type] == 'announcement' }
      expect(group).to include(announcement: a_hash_including(id: board.id.to_s, content: ''))
      expect(group).to_not have_key(:status_id)
      expect(response.parsed_body[:statuses].pluck(:id)).to_not include(status.id.to_s)
      expect(response.body).to_not include('팔로워 전용 본문')
    end

    it 'leaves the post out of v1' do
      get '/api/v1/notifications', headers: headers

      item = response.parsed_body.find { |entry| entry[:type] == 'announcement' }
      expect(item).to include(announcement: a_hash_including(content: ''))
      expect(item).to_not have_key(:status)
      expect(response.body).to_not include('팔로워 전용 본문')
    end

    it 'leaves the post out of the push' do
      subscription = Fabricate(:web_push_subscription, user: user)
      payload = Web::NotificationSerializer.new(notification.reload, scope: subscription, scope_name: :current_push_subscription).as_json

      expect(payload[:body]).to eq ''
    end
  end

  describe 'listing many of them' do
    let(:user) { Fabricate(:user) }
    let(:headers) { { 'Authorization' => "Bearer #{Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read').token}" } }
    let(:staff) { Fabricate(:user, role: UserRole.find_by(name: 'Moderator')).account }

    def add_announcements(count)
      count.times do
        board = Announcement.create!(status: Fabricate(:status, account: staff, visibility: :private), text: 'x', published: true, published_at: Time.now.utc)
        Fabricate(:notification, account: user.account, activity: board, type: :announcement)
        Fabricate(:notification, account: user.account, activity: Fabricate(:status, account: announcer, visibility: :unlisted), type: :announcement)
        Fabricate(:notification, account: user.account, activity: Fabricate(:announcement), type: :announcement)
      end
    end

    def query_count(path)
      get path, headers: headers
      expect(response).to have_http_status(200)

      count = 0
      counter = lambda do |*, payload|
        next if payload[:cached] || %w(SCHEMA TRANSACTION).include?(payload[:name])

        count += 1
      end
      ActiveSupport::Notifications.subscribed(counter, 'sql.active_record') { get path, headers: headers }
      count
    end

    %w(/api/v2/notifications /api/v1/notifications).each do |path|
      it "does not grow with the number of announcements on #{path}" do
        add_announcements(1)
        few = query_count(path)

        add_announcements(4)
        many = query_count(path)

        expect(many).to be <= few + 2
      end
    end
  end
end
