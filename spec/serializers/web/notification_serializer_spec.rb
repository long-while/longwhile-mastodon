# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Web::NotificationSerializer do
  subject(:payload) do
    described_class.new(notification, scope: subscription, scope_name: :current_push_subscription).as_json
  end

  let(:recipient) { Fabricate(:user) }
  let(:sender) { Fabricate(:account) }
  let(:session_token) { Fabricate(:access_token, resource_owner_id: recipient.id) }
  let(:subscription) { Fabricate(:web_push_subscription, user: recipient, access_token: session_token) }

  context 'with a direct message that belongs to a room' do
    let(:status) do
      Fabricate(:status, account: sender, visibility: :direct, text: 'psst').tap do |dm|
        dm.mentions.create!(account: recipient.account)
      end
    end
    let!(:room) { DmRoom.attach_status!(status) }
    let(:notification) { Fabricate(:notification, account: recipient.account, from_account: sender, activity: status.mentions.first, type: :mention) }

    it 'names the recipient account and the room' do
      expect(payload).to include(account_id: recipient.account_id.to_s, dm_room_id: room.id.to_s)
    end

    it 'marks it as direct' do
      expect(payload).to include(direct: true)
    end
  end

  context 'with a legacy direct message that has no room' do
    let(:status) do
      Fabricate(:status, account: sender, visibility: :direct, text: 'psst').tap do |dm|
        dm.mentions.create!(account: recipient.account)
      end
    end
    let(:notification) { Fabricate(:notification, account: recipient.account, from_account: sender, activity: status.mentions.first, type: :mention) }

    it 'has no room but is still marked as direct' do
      expect(payload).to include(dm_room_id: nil, direct: true)
    end
  end

  context 'with a public mention' do
    let(:status) do
      Fabricate(:status, account: sender, visibility: :public, text: 'hi').tap do |post|
        post.mentions.create!(account: recipient.account)
      end
    end
    let(:notification) { Fabricate(:notification, account: recipient.account, from_account: sender, activity: status.mentions.first, type: :mention) }

    it 'is not direct' do
      expect(payload).to include(direct: false)
    end
  end

  context 'with a notification without a status' do
    let(:notification) { Fabricate(:notification, account: recipient.account, from_account: sender, activity: Fabricate(:follow, account: sender, target_account: recipient.account), type: :follow) }

    it 'names the recipient account and no room' do
      expect(payload).to include(account_id: recipient.account_id.to_s, dm_room_id: nil, direct: false)
    end
  end

  describe 'wording' do
    let(:recipient) { Fabricate(:user, locale: 'en') }
    let(:sender) { Fabricate(:account, display_name: '앨리스') }

    context 'with a direct message' do
      let(:status) do
        Fabricate(:status, account: sender, visibility: :direct, text: "**안녕** [color:f00]반가워[/color]\n[center]가운데[/center]").tap do |dm|
          dm.mentions.create!(account: recipient.account)
        end
      end
      let(:notification) { Fabricate(:notification, account: recipient.account, from_account: sender, activity: status.mentions.first, type: :mention) }

      it 'is in Korean even for an English account and calls it a message' do
        expect(payload).to include(preferred_locale: 'ko', title: '앨리스 님의 메시지')
      end

      it 'shows the words without formatting markers' do
        expect(payload[:body]).to eq "안녕 반가워\n가운데"
      end
    end

    context 'with a public mention' do
      let(:status) do
        Fabricate(:status, account: sender, visibility: :public, text: '@bob hi').tap do |post|
          post.mentions.create!(account: recipient.account)
        end
      end
      let(:notification) { Fabricate(:notification, account: recipient.account, from_account: sender, activity: status.mentions.first, type: :mention) }

      it 'keeps the mention wording' do
        expect(payload[:title]).to eq '앨리스 님의 멘션'
      end
    end

    context 'with a content warning' do
      let(:status) do
        Fabricate(:status, account: sender, visibility: :public, spoiler_text: '스포 &amp; 주의', text: '**본문**').tap do |post|
          post.mentions.create!(account: recipient.account)
        end
      end
      let(:notification) { Fabricate(:notification, account: recipient.account, from_account: sender, activity: status.mentions.first, type: :mention) }

      it 'shows the warning instead of the text' do
        expect(payload[:body]).to eq '스포 & 주의'
      end
    end

    context 'with an admin announcement' do
      let(:announcement) { Fabricate(:announcement, text: '**점검** [center]오늘 밤[/center]') }
      let(:notification) { Fabricate(:notification, account: recipient.account, from_account: sender, activity: announcement, type: :announcement) }

      it 'is titled as an announcement with the plain text' do
        expect(payload).to include(notification_type: :announcement, title: '공지', body: "점검\n오늘 밤", dm_room_id: nil)
      end
    end

    context 'with a post by the announcement account' do
      let(:announcer) { Fabricate.build(:account, username: PublicFeed::ANNOUNCEMENT_USERNAME).tap { |account| account.save!(validate: false) } }
      let(:status) { Fabricate(:status, account: announcer, visibility: :unlisted, text: '*새* 소식') }
      let(:notification) { Fabricate(:notification, account: recipient.account, from_account: announcer, activity: status, type: :announcement) }

      it 'uses the post text' do
        expect(payload).to include(title: '공지', body: '새 소식')
      end
    end
  end
end
