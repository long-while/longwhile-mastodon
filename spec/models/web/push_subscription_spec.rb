# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Web::PushSubscription do
  subject { described_class.new(data: data) }

  let(:account) { Fabricate(:account) }

  let(:policy) { 'all' }

  let(:data) do
    {
      policy: policy,

      alerts: {
        mention: true,
        reblog: false,
        follow: true,
        follow_request: false,
        favourite: true,
      },
    }
  end

  describe '#pushable?' do
    let(:notification_type) { :mention }
    let(:notification) { Fabricate(:notification, account: account, type: notification_type) }

    %i(mention reblog follow follow_request favourite).each do |type|
      context "when notification is a #{type}" do
        let(:notification_type) { type }

        it 'returns boolean corresponding to alert setting' do
          expect(subject.pushable?(notification)).to eq data[:alerts][type]
        end
      end
    end

    context 'when policy is all' do
      let(:policy) { 'all' }

      it 'returns true' do
        expect(subject.pushable?(notification)).to be true
      end
    end

    context 'when policy is none' do
      let(:policy) { 'none' }

      it 'returns false' do
        expect(subject.pushable?(notification)).to be false
      end
    end

    context 'when policy is followed' do
      let(:policy) { 'followed' }

      context 'when notification is from someone you follow' do
        before do
          account.follow!(notification.from_account)
        end

        it 'returns true' do
          expect(subject.pushable?(notification)).to be true
        end
      end

      context 'when notification is not from someone you follow' do
        it 'returns false' do
          expect(subject.pushable?(notification)).to be false
        end
      end
    end

    context 'when policy is follower' do
      let(:policy) { 'follower' }

      context 'when notification is from someone who follows you' do
        before do
          notification.from_account.follow!(account)
        end

        it 'returns true' do
          expect(subject.pushable?(notification)).to be true
        end
      end

      context 'when notification is not from someone who follows you' do
        it 'returns false' do
          expect(subject.pushable?(notification)).to be false
        end
      end
    end

    context 'with an announcement' do
      let(:announcement_notification) { Notification.new(type: :announcement, activity: Fabricate(:announcement)) }

      it 'is pushed to an old subscription that has no announcement key' do
        expect(described_class.new(data: { 'policy' => 'all', 'alerts' => { 'mention' => true } }).pushable?(announcement_notification)).to be true
      end

      it 'is not pushed when turned off' do
        expect(described_class.new(data: { 'policy' => 'all', 'alerts' => { 'announcement' => false } }).pushable?(announcement_notification)).to be false
      end

      it 'is not pushed when the policy is none' do
        expect(described_class.new(data: { 'policy' => 'none', 'alerts' => {} }).pushable?(announcement_notification)).to be false
      end

      it 'keeps other types off when their key is missing' do
        mention_notification = Notification.new(type: :mention, activity: Fabricate(:mention))

        expect(described_class.new(data: { 'policy' => 'all', 'alerts' => { 'announcement' => true } }).pushable?(mention_notification)).to be_falsey
      end
    end
  end

  describe '#pushable? for the web app' do
    let(:everything_on) { { 'policy' => 'all', 'alerts' => Notification::TYPES.index_with { true }.transform_keys(&:to_s) } }
    let(:favourite) { Notification.new(type: :favourite, activity: Fabricate(:favourite)) }
    let(:mention) { Notification.new(type: :mention, activity: Fabricate(:mention)) }
    let(:follow) { Notification.new(type: :follow, activity: Fabricate(:follow)) }

    it 'pushes only the kinds the web app keeps to a subscription made by the web app' do
      subscription = Fabricate(:web_push_subscription, data: everything_on)
      Fabricate(:session_activation, user: subscription.user, web_push_subscription: subscription)

      expect(subscription.reload.web_app_subscription?).to be true
      expect(subscription.pushable?(mention)).to be true
      expect(subscription.pushable?(follow)).to be true
      expect(subscription.pushable?(favourite)).to be false
    end

    it 'leaves third-party app subscriptions to their own choices' do
      subscription = Fabricate(:web_push_subscription, data: everything_on)

      expect(subscription.web_app_subscription?).to be false
      expect(subscription.pushable?(favourite)).to be true
    end

    it 'keeps the list and the settings screen in step' do
      expect(described_class::WEB_APP_ALERTS).to eq NotificationSettingsHelper::PUSH_ALERT_TYPES
      expect(described_class::WEB_APP_ALERTS).to all(satisfy { |type| Notification::TYPES.include?(type.to_sym) })
    end
  end

  describe 'Delegations' do
    it { is_expected.to delegate_method(:token).to(:access_token).with_prefix(:associated_access) }
  end
end
