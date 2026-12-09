# frozen_string_literal: true

require 'rails_helper'

RSpec.describe AnnouncementNotificationService, :inline_jobs do
  subject(:service) { described_class.new }

  let!(:announcer) { Fabricate(:user, account: Fabricate.build(:account, username: PublicFeed::ANNOUNCEMENT_USERNAME).tap { |account| account.save!(validate: false) }).account }
  let!(:alice) { Fabricate(:user).account }
  let!(:bob) { Fabricate(:user).account }

  before do
    Fabricate(:user, confirmed_at: nil)
    Fabricate(:user, account: Fabricate(:account, suspended_at: Time.now.utc))
    Fabricate(:user, disabled: true)
  end

  def announcement_notifications_for(activity)
    Notification.where(activity: activity, type: 'announcement')
  end

  describe 'an admin announcement' do
    let(:announcement) { Fabricate(:announcement, text: '**점검** 안내') }

    it 'notifies every active local user from the announcement account' do
      service.call(announcement)

      notifications = announcement_notifications_for(announcement)
      expect(notifications.pluck(:account_id)).to contain_exactly(alice.id, bob.id)
      expect(notifications.pluck(:from_account_id).uniq).to eq [announcer.id]
    end

    it 'marks the announcement as notified' do
      expect { service.call(announcement) }.to change { announcement.reload.notified_at }.from(nil)
    end

    it 'sends only once even when published again' do
      service.call(announcement)
      described_class.remove_for('Announcement', announcement.id)

      expect { service.call(announcement.reload) }.to_not change(Notification, :count)
    end

    it 'does not notify an unpublished announcement' do
      announcement.update!(published: false)

      expect { service.call(announcement) }.to_not change(Notification, :count)
    end

    context 'without an announcement account' do
      before { announcer.destroy! }

      it 'is sent from the representative account' do
        service.call(announcement)

        expect(announcement_notifications_for(announcement).pluck(:from_account_id).uniq).to eq [Account.representative.id]
      end
    end
  end

  describe 'a post by the announcement account' do
    let(:status) { Fabricate(:status, account: announcer, visibility: :unlisted, text: '새 소식') }

    it 'is not sent for the post itself' do
      expect { service.call(status) }.to_not change(Notification, :count)
    end

    it 'is sent once the post is put on the announcement board' do
      board = Announcement.create!(status: status, text: 'x', published: true, published_at: Time.now.utc)

      service.call(board)

      expect(announcement_notifications_for(board).pluck(:account_id)).to contain_exactly(alice.id, bob.id)
    end

    it 'is not sent again for a post already announced the old way' do
      NotifyService.new.call(alice, :announcement, status)
      board = Announcement.create!(status: status, text: 'x', published: true, published_at: Time.now.utc)

      expect { service.call(board) }.to_not change(Notification, :count)
    end
  end

  describe 'a staff post put on the announcement board' do
    let(:staff) { Fabricate(:user, role: UserRole.find_by(name: 'Moderator')).account }
    let(:status) { Fabricate(:status, account: staff, visibility: :private, text: '공지에 올린 글') }
    let(:board) { Announcement.create!(status: status, text: 'x', published: true, published_at: Time.now.utc) }

    it 'notifies everyone but the staff member, pointing at the post' do
      service.call(board)

      notifications = announcement_notifications_for(board)
      expect(notifications.pluck(:account_id)).to contain_exactly(alice.id, bob.id)
      expect(notifications.first.target_status).to eq status
    end

    it 'is sent from the announcement account when there is one' do
      service.call(board)

      expect(announcement_notifications_for(board).pluck(:from_account_id).uniq).to eq [announcer.id]
    end
  end

  describe 'a staff post announced, withdrawn and announced again' do
    let(:staff) { Fabricate(:user, role: UserRole.find_by(name: 'Moderator')).account }
    let(:status) { Fabricate(:status, account: staff, visibility: :private, text: '다시 올릴 글') }

    it 'notifies once' do
      AnnounceStatusService.new.call(status)
      expect(Notification.where(type: 'announcement').count).to eq 2

      UnannounceStatusService.new.call(status)
      expect(Notification.where(type: 'announcement').count).to eq 0

      expect { AnnounceStatusService.new.call(status) }.to_not change(Notification, :count)
    end

    it 'announces a different post normally' do
      AnnounceStatusService.new.call(status)
      UnannounceStatusService.new.call(status)

      other = Fabricate(:status, account: staff, visibility: :private, text: '다른 글')

      expect { AnnounceStatusService.new.call(other) }.to change { Notification.where(type: 'announcement').count }.by(2)
    end

    it 'lets a retry send again when the first attempt failed before queueing' do
      board = Announcement.create!(status: status, text: 'x', published: true, published_at: Time.now.utc)
      allow(LocalNotificationWorker).to receive(:push_bulk).and_raise(StandardError, 'boom')

      expect { service.call(board) }.to raise_error(StandardError, 'boom')
      allow(LocalNotificationWorker).to receive(:push_bulk).and_call_original

      expect { service.call(board.reload) }.to change { Notification.where(type: 'announcement').count }.by(2)
    end
  end

  describe 'blocks and policies' do
    let(:announcement) { Fabricate(:announcement) }

    it 'reaches users who blocked or muted the sender' do
      alice.block!(announcer)
      bob.mute!(announcer, notifications: true)

      service.call(announcement)

      expect(announcement_notifications_for(announcement).pluck(:account_id)).to contain_exactly(alice.id, bob.id)
    end

    it 'is never filtered' do
      Fabricate(:notification_policy, account: alice, for_not_following: :filter)

      service.call(announcement)

      expect(announcement_notifications_for(announcement).find_by(account: alice)).to_not be_filtered
    end
  end

  describe '.remove_for' do
    let(:announcement) { Fabricate(:announcement) }

    it 'deletes the announcement notifications only' do
      service.call(announcement)
      other = Fabricate(:notification, account: alice, activity: Fabricate(:status), type: :status)

      described_class.remove_for('Announcement', announcement.id)

      expect(announcement_notifications_for(announcement)).to be_empty
      expect(other.reload).to be_present
    end
  end

  describe 'people blocked by the author or the sender' do
    let(:staff) { Fabricate(:user, role: UserRole.find_by(name: 'Moderator')).account }
    let(:board) { Announcement.create!(status: Fabricate(:status, account: staff, visibility: :private, text: '팔로워 전용'), text: 'x', published: true, published_at: Time.now.utc) }

    it 'skips people the staff author blocked' do
      staff.block!(alice)

      service.call(board)

      expect(announcement_notifications_for(board).pluck(:account_id)).to contain_exactly(bob.id)
    end

    it 'skips people the announcement account blocked' do
      announcer.block!(alice)

      service.call(Fabricate(:announcement))

      expect(Notification.where(type: 'announcement').pluck(:account_id)).to contain_exactly(bob.id)
    end
  end

  describe 'a failure while enqueueing' do
    let(:announcement) { Fabricate(:announcement) }

    before { stub_const("#{described_class}::BATCH_SIZE", 1) }

    def fail_after_first_batch
      calls = 0
      allow(LocalNotificationWorker).to receive(:push_bulk).and_wrap_original do |original, *args, &block|
        calls += 1
        raise Redis::CannotConnectError, 'down' if calls == 2

        original.call(*args, &block)
      end
    end

    it 'releases the claim so that a retry reaches everybody' do
      fail_after_first_batch

      expect { service.call(announcement) }.to raise_error(Redis::CannotConnectError)
      expect(announcement.reload.notified_at).to be_nil

      RSpec::Mocks.space.proxy_for(LocalNotificationWorker).reset
      described_class.new.call(announcement.reload)

      expect(announcement_notifications_for(announcement).pluck(:account_id)).to contain_exactly(alice.id, bob.id)
    end
  end

  describe 'unpublishing while sending' do
    let(:announcement) { Fabricate(:announcement) }

    before { stub_const("#{described_class}::BATCH_SIZE", 1) }

    it 'stops before the next batch' do
      allow(LocalNotificationWorker).to receive(:push_bulk).and_wrap_original do |original, *args, &block|
        original.call(*args, &block)
        announcement.update!(published: false)
      end

      service.call(announcement)

      expect(announcement_notifications_for(announcement).count).to eq 1
    end

    it 'drops jobs that run after the announcement was taken down' do
      announcement.update!(published: false)

      expect { LocalNotificationWorker.new.perform(alice.id, announcement.id, 'Announcement', 'announcement') }.to_not change(Notification, :count)
    end
  end

  describe NotifyService do
    it 'does not create an announcement notification for a post the recipient cannot see' do
      staff = Fabricate(:user, role: UserRole.find_by(name: 'Moderator')).account
      board = Announcement.create!(status: Fabricate(:status, account: staff, visibility: :private), text: 'x', published: true, published_at: Time.now.utc)
      staff.block!(alice)

      expect { described_class.new.call(alice, :announcement, board) }.to_not change(Notification, :count)
    end

    it 'still notifies a recipient who blocked the sender' do
      alice.block!(announcer)

      expect { described_class.new.call(alice, :announcement, Fabricate(:announcement)) }.to change(Notification, :count).by(1)
    end
  end
end
