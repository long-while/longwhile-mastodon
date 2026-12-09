# frozen_string_literal: true

require 'rails_helper'

RSpec.describe REST::NotificationSerializer do
  describe 'an announcement notification' do
    let(:recipient) { Fabricate(:account) }
    let(:sender) { Fabricate(:account) }
    let(:notification) { Fabricate(:notification, account: recipient, from_account: sender, activity: activity, type: :announcement) }

    def viewer(extra = {})
      { scope: Fabricate(:user, account: recipient), scope_name: :current_user }.merge(extra)
    end

    def v1
      serialized_record_json(notification, described_class, options: viewer)
    end

    def v2
      serialized_record_json(NotificationGroup.from_notifications([notification]).first, REST::NotificationGroupSerializer, options: viewer)
    end

    context 'with an admin announcement' do
      let(:activity) { Fabricate(:announcement, text: '**점검** 안내').tap { |record| record.update_column(:published_at, Time.utc(2026, 12, 1, 10)) } }

      it 'carries the announcement without a status in v1' do
        expect(v1).to include(
          'type' => 'announcement',
          'announcement' => { 'id' => activity.id.to_s, 'content' => '<p><strong>점검</strong> 안내</p>', 'published_at' => activity.reload.published_at.as_json }
        )
        expect(v1).to_not have_key('status')
      end

      it 'carries the same announcement without a status id in v2' do
        expect(v2).to include('type' => 'announcement', 'announcement' => v1['announcement'])
        expect(v2).to_not have_key('status_id')
      end
    end

    context 'with a staff post put on the board' do
      let(:status) { Fabricate(:status, account: sender, visibility: :private, text: '공지에 올린 글') }
      let(:activity) { Announcement.create!(status: status, text: 'x', published: true, published_at: Time.now.utc) }

      it 'points at the post' do
        expect(v1['status']).to include('id' => status.id.to_s)
        expect(v1['announcement']).to include('id' => activity.id.to_s, 'content' => '<p>공지에 올린 글</p>')
        expect(v2).to include('status_id' => status.id.to_s)
      end
    end

    context 'with a post by the announcement account' do
      let(:announcer) { Fabricate.build(:account, username: PublicFeed::ANNOUNCEMENT_USERNAME).tap { |account| account.save!(validate: false) } }
      let(:activity) { Fabricate(:status, account: announcer, visibility: :unlisted, text: '새 소식') }

      it 'has no announcement id and uses the post' do
        expect(v1['status']).to include('id' => activity.id.to_s)
        expect(v1['announcement']).to eq('id' => nil, 'content' => '<p>새 소식</p>', 'published_at' => activity.created_at.as_json)
        expect(v2).to include('status_id' => activity.id.to_s, 'announcement' => v1['announcement'])
      end
    end

    context 'with a client that does not know the type' do
      let(:activity) { Fabricate(:announcement) }

      it 'adds a fallback' do
        json = serialized_record_json(notification, described_class, options: viewer(supported_notification_types: %w(mention)))

        expect(json['fallback']).to include('title' => I18n.t('notification_fallbacks.announcement.title'))
      end
    end
  end
end
