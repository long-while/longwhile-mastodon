# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Notification do
  describe 'the announcement type' do
    let(:recipient) { Fabricate(:account) }

    describe '#target_status' do
      it 'is the post of an announcement made from a post' do
        status = Fabricate(:status)
        announcement = Announcement.create!(status: status, text: 'x', published: true, published_at: Time.now.utc)

        expect(described_class.new(account: recipient, type: :announcement, activity: announcement).target_status).to eq status
      end

      it 'is nil for an admin announcement, even when a status shares its id' do
        announcement = Fabricate(:announcement)
        Fabricate(:status, id: announcement.id)

        expect(described_class.new(account: recipient, type: :announcement, activity: announcement).target_status).to be_nil
      end

      it 'is the post itself for a post by the announcement account' do
        status = Fabricate(:status)

        expect(described_class.new(account: recipient, type: :announcement, activity: status).target_status).to eq status
      end
    end

    describe 'from_account' do
      it 'is the staff member who put a post on the board when there is no announcement account' do
        status = Fabricate(:status)
        announcement = Announcement.create!(status: status, text: 'x', published: true, published_at: Time.now.utc)

        expect(described_class.new(account: recipient, type: :announcement, activity: announcement).from_account_id).to eq status.account_id
      end

      it 'is the representative account for an admin announcement without an announcement account' do
        expect(described_class.new(account: recipient, type: :announcement, activity: Fabricate(:announcement)).from_account_id).to eq Account.representative.id
      end
    end

    describe NotifyService do
      let(:user) { Fabricate(:user) }
      let(:announcement) { Fabricate(:announcement) }

      before do
        Fabricate(:web_push_subscription, user: user, data: { policy: 'all', alerts: { announcement: true } })
        allow(Web::PushNotificationWorker).to receive(:push_bulk)
      end

      it 'pushes it and does not email it' do
        user.settings['notification_emails.mention'] = true
        user.save!

        expect { described_class.new.call(user.account, :announcement, announcement) }.to change(Notification, :count).by(1)
        expect(Web::PushNotificationWorker).to have_received(:push_bulk).with([an_instance_of(Web::PushSubscription)])
      end
    end

    describe '.preload_cache_collection_target_statuses' do
      it 'swaps in the cached post for both kinds of activity' do
        status = Fabricate(:status)
        board = Announcement.create!(status: Fabricate(:status), text: 'x', published: true, published_at: Time.now.utc)
        notifications = [
          Fabricate(:notification, account: recipient, activity: status, type: :announcement),
          Fabricate(:notification, account: recipient, activity: board, type: :announcement),
        ].map { |notification| described_class.find(notification.id) }

        result = described_class.preload_cache_collection_target_statuses(notifications) { |statuses| statuses }

        expect(result.map(&:target_status)).to eq [status, board.status]
      end
    end
  end

  describe Notification::AnnouncementVisibility do
    let(:recipient) { Fabricate(:account) }
    let(:staff) { Fabricate(:user, role: UserRole.find_by(name: 'Moderator')).account }

    def visible?(status, viewer = recipient)
      described_class.new(viewer, [status]).visible?(status)
    end

    it 'shows a followers-only post while it is on the board' do
      status = Fabricate(:status, account: staff, visibility: :private)
      Announcement.create!(status: status, text: 'x', published: true, published_at: Time.now.utc)

      expect(visible?(status)).to be true
    end

    it 'shows an unlisted post while it is on the board, and not once it is off' do
      status = Fabricate(:status, account: staff, visibility: :unlisted)
      board = Announcement.create!(status: status, text: 'x', published: true, published_at: Time.now.utc)

      expect(visible?(status)).to be true

      board.update!(published: false)
      expect(visible?(status)).to be false
    end

    it 'falls back to the policy once the post is off the board' do
      status = Fabricate(:status, account: staff, visibility: :private)

      expect(visible?(status)).to be false
      recipient.follow!(staff)
      expect(visible?(status)).to be true
    end

    it 'hides a post from someone the author blocked' do
      status = Fabricate(:status, account: staff, visibility: :public)
      staff.block!(recipient)

      expect(visible?(status)).to be false
    end

    it 'does not let staff read a direct message through it' do
      admin = Fabricate(:user, role: UserRole.find_by(name: 'Owner')).account
      status = Fabricate(:status, account: staff, visibility: :direct)

      expect(visible?(status, admin)).to be false
    end
  end
end
