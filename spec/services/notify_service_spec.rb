# frozen_string_literal: true

require 'rails_helper'

RSpec.describe NotifyService do
  subject { described_class.new.call(recipient, type, activity) }

  let(:user) { Fabricate(:user) }
  let(:recipient) { user.account }
  let(:sender) { Fabricate(:account, domain: 'example.com') }
  let(:activity) { Fabricate(:follow, account: sender, target_account: recipient) }
  let(:type) { :follow }

  it { expect { subject }.to change(Notification, :count).by(1) }

  it 'does not notify when sender is blocked' do
    recipient.block!(sender)
    expect { subject }.to_not change(Notification, :count)
  end

  it 'does not notify when sender is muted with hide_notifications' do
    recipient.mute!(sender, notifications: true)
    expect { subject }.to_not change(Notification, :count)
  end

  it 'does notify when sender is muted without hide_notifications' do
    recipient.mute!(sender, notifications: false)
    expect { subject }.to change(Notification, :count)
  end

  it 'does not notify when sender\'s domain is blocked' do
    recipient.block_domain!(sender.domain)
    expect { subject }.to_not change(Notification, :count)
  end

  it 'does still notify when sender\'s domain is blocked but sender is followed' do
    recipient.block_domain!(sender.domain)
    recipient.follow!(sender)
    expect { subject }.to change(Notification, :count)
  end

  it 'does not notify when sender is silenced and not followed' do
    sender.silence!
    subject
    expect(Notification.find_by(activity: activity).filtered?).to be true
  end

  it 'does not notify when recipient is suspended' do
    recipient.suspend!
    expect { subject }.to_not change(Notification, :count)
  end

  it 'does not notify when recipient is deleted' do
    recipient.mark_deleted!
    expect { subject }.to_not change(Notification, :count)
  end

  describe 'reblogs' do
    let(:status)   { Fabricate(:status, account: Fabricate(:account)) }
    let(:activity) { Fabricate(:status, account: sender, reblog: status) }
    let(:type)     { :reblog }

    it 'shows reblogs by default' do
      recipient.follow!(sender)
      expect { subject }.to change(Notification, :count)
    end

    it 'shows reblogs when explicitly enabled' do
      recipient.follow!(sender, reblogs: true)
      expect { subject }.to change(Notification, :count)
    end

    it 'shows reblogs when disabled' do
      recipient.follow!(sender, reblogs: false)
      expect { subject }.to change(Notification, :count)
    end
  end

  describe 'edit notifications' do
    let(:recipient) { user.account }
    let(:sender) { Fabricate(:account) }
    let(:activity) { Fabricate(:status, account: sender, visibility: :private) }
    let(:type) { :update }

    it 'notifies someone who reblogged the status' do
      expect { subject }.to change(Notification, :count).by(1)
    end

    it 'does not notify someone the author has blocked' do
      sender.block!(recipient)

      expect { subject }.to_not change(Notification, :count)
    end
  end

  context 'with muted and blocked users' do
    let(:asshole)  { Fabricate(:account, username: 'asshole') }
    let(:reply_to) { Fabricate(:status, account: asshole) }
    let(:activity) { Fabricate(:mention, account: recipient, status: Fabricate(:status, account: sender, thread: reply_to)) }
    let(:type)     { :mention }

    it 'does not notify when conversation is muted' do
      recipient.mute_conversation!(activity.status.conversation)
      expect { subject }.to_not change(Notification, :count)
    end

    it 'does not notify when it is a reply to a blocked user' do
      recipient.block!(asshole)
      expect { subject }.to_not change(Notification, :count)
    end
  end

  context 'with sender as recipient' do
    let(:sender) { recipient }

    it 'does not notify when recipient is the sender' do
      expect { subject }.to_not change(Notification, :count)
    end
  end

  describe 'email' do
    before do
      user.settings.update('notification_emails.follow': enabled)
      user.save
    end

    context 'when email notification is enabled' do
      let(:enabled) { true }

      it 'sends email', :inline_jobs do
        emails = capture_emails { subject }

        expect(emails.size)
          .to eq(1)
        expect(emails.first)
          .to have_attributes(
            to: contain_exactly(user.email),
            subject: eq(I18n.t('notification_mailer.follow.subject', name: sender.acct, locale: ApplicationMailer::MAIL_LOCALE))
          )
      end
    end

    context 'when email notification is disabled' do
      let(:enabled) { false }

      it "doesn't send email" do
        emails = capture_emails { subject }

        expect(emails).to be_empty
      end
    end
  end

  context 'when the blocked sender has a role' do
    let(:sender) { Fabricate(:user, role: sender_role).account }
    let(:activity) { Fabricate(:mention, status: Fabricate(:status, account: sender)) }
    let(:type) { :mention }

    before do
      recipient.block!(sender)
    end

    context 'when the role is a visible moderator' do
      let(:sender_role) { Fabricate(:user_role, highlighted: true, permissions: UserRole::FLAGS[:manage_users]) }

      it 'does notify' do
        expect { subject }.to change(Notification, :count)
      end
    end

    context 'when the role is a non-visible moderator' do
      let(:sender_role) { Fabricate(:user_role, highlighted: false, permissions: UserRole::FLAGS[:manage_users]) }

      it 'does not notify' do
        expect { subject }.to_not change(Notification, :count)
      end
    end

    context 'when the role is a visible non-moderator' do
      let(:sender_role) { Fabricate(:user_role, highlighted: true) }

      it 'does not notify' do
        expect { subject }.to_not change(Notification, :count)
      end
    end
  end

  context 'with a direct message while DM chat is enabled' do
    let(:unknown)  { Fabricate(:account, username: 'unknown') }
    let(:status)   { Fabricate(:status, account: unknown, visibility: :direct) }
    let(:activity) { Fabricate(:mention, account: recipient, status: status) }
    let(:type)     { :mention }

    before do
      allow(Mastodon::DmChat).to receive(:enabled?).and_return(true)
      allow(redis).to receive(:exists?).and_return(true)
      allow(redis).to receive(:publish)
    end

    it 'creates the notification so that automated clients can see it' do
      expect { subject }.to change(Notification, :count).by(1)
    end

    it 'never marks it filtered' do
      Fabricate(:notification_policy, account: recipient, filter_private_mentions: true)

      subject

      expect(Notification.last).to_not be_filtered
    end

    it 'does not raise a notification request' do
      Fabricate(:notification_policy, account: recipient, filter_private_mentions: true)

      expect { subject }.to_not change(NotificationRequest, :count)
    end

    it 'pushes to streaming so that the bot receives it' do
      subject

      expect(redis).to have_received(:publish).with("timeline:#{recipient.id}:notifications", anything)
    end

    it 'updates the legacy conversation list' do
      expect { subject }.to change(AccountConversation, :count).by(1)
    end

    context 'with push subscriptions registered' do
      let(:alerts) { { alerts: { mention: true } } }

      let!(:app_subscription) do
        Fabricate(:web_push_subscription, user: user, data: alerts)
      end

      let!(:browser_subscription) do
        Fabricate(:web_push_subscription,
                  user: user,
                  data: alerts,
                  access_token: Fabricate(:accessible_access_token,
                                          resource_owner_id: user.id,
                                          application: Fabricate(:application, superapp: true)))
      end

      before { allow(Web::PushNotificationWorker).to receive(:push_bulk) }

      it 'pushes to the app and to the browser' do
        subject

        expect(Web::PushNotificationWorker).to have_received(:push_bulk).with(contain_exactly(app_subscription, browser_subscription))
      end

      context 'when the message is a member change notice' do
        let(:status) { Fabricate(:status, account: unknown, visibility: :direct, spoiler_text: DmRoom::MEMBER_EVENT_PREFIX, text: 'A 님이 B 님을 초대했습니다.') }

        it 'still creates the notification and streams it' do
          expect { subject }.to change(Notification, :count).by(1)
          expect(redis).to have_received(:publish).with("timeline:#{recipient.id}:notifications", anything)
        end

        it 'does not push it' do
          subject

          expect(Web::PushNotificationWorker).to_not have_received(:push_bulk)
        end
      end

      it 'skips subscriptions that turned the mention alert off' do
        browser_subscription.destroy!
        app_subscription.update!(data: { alerts: { mention: false } })

        subject

        expect(Web::PushNotificationWorker).to have_received(:push_bulk).with([])
      end
    end
  end

  context 'with a direct message while DM chat is disabled' do
    let(:unknown)  { Fabricate(:account, username: 'unknown') }
    let(:status)   { Fabricate(:status, account: unknown, visibility: :direct) }
    let(:activity) { Fabricate(:mention, account: recipient, status: status) }
    let(:type)     { :mention }

    before do
      allow(Mastodon::DmChat).to receive(:enabled?).and_return(false)
      Fabricate(:notification_policy, account: recipient, filter_private_mentions: true)
    end

    it 'filters the private mention as upstream does' do
      subject

      expect(Notification.last).to be_filtered
    end
  end

  context 'with a quote inside a direct message while DM chat is enabled' do
    let(:unknown)  { Fabricate(:account, username: 'unknown') }
    let(:quoted)   { Fabricate(:status, account: recipient, visibility: :unlisted) }
    let(:status)   { Fabricate(:status, account: unknown, visibility: :direct) }
    let(:activity) { Fabricate(:quote, status: status, quoted_status: quoted, state: :accepted) }
    let(:type)     { :quote }

    let!(:subscription) { Fabricate(:web_push_subscription, user: user, data: { alerts: { quote: true } }) }

    before do
      allow(Mastodon::DmChat).to receive(:enabled?).and_return(true)
      allow(redis).to receive(:exists?).and_return(true)
      allow(redis).to receive(:publish)
      allow(Web::PushNotificationWorker).to receive(:push_bulk)
      user.settings.update('notification_emails.quote': true, always_send_emails: true)
      user.save
    end

    it 'keeps the record but sends it through no human channel', :aggregate_failures, :inline_jobs do
      emails = capture_emails { expect { subject }.to change(Notification, :count).by(1) }

      expect(emails).to be_empty
      expect(Web::PushNotificationWorker).to_not have_received(:push_bulk)
      expect(redis).to_not have_received(:publish).with("timeline:#{recipient.id}:notifications", anything)
    end

    it 'does not raise a notification request' do
      Fabricate(:notification_policy, account: recipient, filter_not_following: true)

      expect { subject }.to_not change(NotificationRequest, :count)
      expect(Notification.last).to_not be_filtered
    end

    context 'when the quoting status is not a direct message' do
      let(:status) { Fabricate(:status, account: unknown, visibility: :private) }

      it 'pushes it as usual' do
        subject

        expect(Web::PushNotificationWorker).to have_received(:push_bulk).with([subscription])
      end
    end
  end

  context 'with filtered notifications' do
    let(:unknown)  { Fabricate(:account, username: 'unknown') }
    let(:status)   { Fabricate(:status, account: unknown) }
    let(:activity) { Fabricate(:mention, account: recipient, status: status) }
    let(:type)     { :mention }

    before do
      Fabricate(:notification_policy, account: recipient, filter_not_following: true)
    end

    it 'creates a filtered notification' do
      expect { subject }.to change(Notification, :count)
      expect(Notification.last).to be_filtered
    end

    context 'when no notification request exists' do
      it 'creates a notification request' do
        expect { subject }.to change(NotificationRequest, :count)
      end
    end

    context 'when a notification request exists' do
      let!(:notification_request) do
        Fabricate(:notification_request, account: recipient, from_account: unknown, last_status: Fabricate(:status, account: unknown))
      end

      it 'updates the existing notification request' do
        expect { subject }.to_not change(NotificationRequest, :count)
        expect(notification_request.reload.last_status).to eq status
      end
    end
  end

  describe NotifyService::DropCondition do
    subject { described_class.new(notification) }

    let(:activity) { Fabricate(:mention, status: Fabricate(:status)) }
    let(:notification) { Fabricate(:notification, type: :mention, activity: activity, from_account: activity.status.account, account: activity.account) }

    describe '#drop' do
      context 'when sender is silenced and recipient has a default policy' do
        before do
          notification.from_account.silence!
        end

        it 'returns false' do
          expect(subject.drop?).to be false
        end
      end

      context 'when sender is silenced and recipient has a policy to ignore silenced accounts' do
        before do
          notification.from_account.silence!
          notification.account.create_notification_policy!(for_limited_accounts: :drop)
        end

        it 'returns true' do
          expect(subject.drop?).to be true
        end
      end

      context 'when sender is considered silenced through `silenced` option and recipient has a policy to ignore silenced accounts' do
        subject { described_class.new(notification, silenced: true) }

        before do
          notification.account.create_notification_policy!(for_limited_accounts: :drop)
        end

        it 'returns true' do
          expect(subject.drop?).to be true
        end
      end

      context 'when sender is new and recipient has a default policy' do
        it 'returns false' do
          expect(subject.drop?).to be false
        end
      end

      context 'when sender is new and recipient has a policy to ignore new accounts' do
        before do
          notification.account.create_notification_policy!(for_new_accounts: :drop)
        end

        it 'returns true' do
          expect(subject.drop?).to be true
        end
      end

      context 'when sender is new and followed and recipient has a policy to ignore new accounts' do
        before do
          notification.account.create_notification_policy!(for_new_accounts: :drop)
          notification.account.follow!(notification.from_account)
        end

        it 'returns false' do
          expect(subject.drop?).to be false
        end
      end

      context 'when recipient has blocked sender' do
        before do
          notification.account.block!(notification.from_account)
        end

        it 'returns true' do
          expect(subject.drop?).to be true
        end
      end

      context 'with bot policies' do
        let(:bot_sender) { Fabricate(:account, bot: true) }
        let(:human_sender) { Fabricate(:account, bot: false) }
        let(:original_status) { Fabricate(:status) }
        let(:recipient) { Fabricate(:account) }

        def reblog_notification(from)
          activity = Fabricate(:status, account: from, reblog: original_status)
          Fabricate(:notification, type: :reblog, activity: activity, from_account: from, account: recipient)
        end

        before do
          recipient.create_notification_policy!(
            for_not_following: :accept,
            for_not_followers: :accept,
            for_new_accounts: :accept,
            for_private_mentions: :accept,
            for_limited_accounts: :accept,
            for_bots: bots_policy
          )
        end

        context 'when recipient is dropping bots' do
          let(:bots_policy) { :drop }

          it 'drops bot reblogs' do
            notification = reblog_notification(bot_sender)
            expect(described_class.new(notification).drop?).to be true
          end

          it 'keeps human reblogs' do
            notification = reblog_notification(human_sender)
            expect(described_class.new(notification).drop?).to be false
          end
        end

        context 'when recipient is filtering bots' do
          let(:bots_policy) { :filter }

          it 'does not drop bot reblogs' do
            notification = reblog_notification(bot_sender)
            expect(described_class.new(notification).drop?).to be false
          end
        end

        context 'when recipient is accepting bots' do
          let(:bots_policy) { :accept }

          it 'does not drop bot reblogs' do
            notification = reblog_notification(bot_sender)
            expect(described_class.new(notification).drop?).to be false
          end
        end
      end
    end
  end

  describe NotifyService::FilterCondition do
    subject { described_class.new(notification) }

    let(:activity) { Fabricate(:mention, status: Fabricate(:status)) }
    let(:notification) { Fabricate(:notification, type: :mention, activity: activity, from_account: activity.status.account, account: activity.account) }

    describe '#filter?' do
      context 'when sender is silenced' do
        before do
          notification.from_account.silence!
        end

        it 'returns true' do
          expect(subject.filter?).to be true
        end

        context 'when recipient follows sender' do
          before do
            notification.account.follow!(notification.from_account)
          end

          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end

        context 'when recipient is allowing limited accounts' do
          before do
            notification.account.create_notification_policy!(for_limited_accounts: :accept)
          end

          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end
      end

      context 'when sender is considered silenced through the `silenced` option' do
        subject { described_class.new(notification, silenced: true) }

        it 'returns true' do
          expect(subject.filter?).to be true
        end

        context 'when recipient follows sender' do
          before do
            notification.account.follow!(notification.from_account)
          end

          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end

        context 'when recipient is allowing limited accounts' do
          before do
            notification.account.create_notification_policy!(for_limited_accounts: :accept)
          end

          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end
      end

      context 'when recipient is filtering not-followed senders' do
        before do
          Fabricate(:notification_policy, account: notification.account, filter_not_following: true)
        end

        it 'returns true' do
          expect(subject.filter?).to be true
        end

        context 'when sender has permission' do
          before do
            Fabricate(:notification_permission, account: notification.account, from_account: notification.from_account)
          end

          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end

        context 'when sender is a moderator' do
          let(:sender_role) { Fabricate(:user_role, highlighted: true, permissions: UserRole::FLAGS[:manage_users]) }
          let(:sender) { Fabricate(:user, role: sender_role).account }
          let(:activity) { Fabricate(:mention, status: Fabricate(:status, account: sender)) }

          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end

        context 'when sender is followed by recipient' do
          before do
            notification.account.follow!(notification.from_account)
          end

          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end
      end

      context 'when recipient is filtering not-followers' do
        before do
          Fabricate(:notification_policy, account: notification.account, filter_not_followers: true)
        end

        it 'returns true' do
          expect(subject.filter?).to be true
        end

        context 'when sender has permission' do
          before do
            Fabricate(:notification_permission, account: notification.account, from_account: notification.from_account)
          end

          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end

        context 'when sender follows recipient' do
          before do
            notification.from_account.follow!(notification.account)
          end

          it 'returns true' do
            expect(subject.filter?).to be true
          end
        end

        context 'when sender follows recipient for longer than 3 days' do
          before do
            follow = notification.from_account.follow!(notification.account)
            follow.update(created_at: 4.days.ago)
          end

          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end
      end

      context 'when recipient is filtering new accounts' do
        before do
          Fabricate(:notification_policy, account: notification.account, filter_new_accounts: true)
        end

        it 'returns true' do
          expect(subject.filter?).to be true
        end

        context 'when sender has permission' do
          before do
            Fabricate(:notification_permission, account: notification.account, from_account: notification.from_account)
          end

          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end

        context 'when sender is older than 30 days' do
          before do
            notification.from_account.update(created_at: 31.days.ago)
          end

          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end
      end

      context 'when recipient is not filtering anyone' do
        before do
          Fabricate(:notification_policy, account: notification.account)
        end

        it 'returns false' do
          expect(subject.filter?).to be false
        end
      end

      context 'when recipient is filtering unsolicited private mentions' do
        before do
          Fabricate(:notification_policy, account: notification.account, filter_private_mentions: true)
        end

        context 'when notification is not a private mention' do
          it 'returns false' do
            expect(subject.filter?).to be false
          end
        end

        context 'when notification is a private mention' do
          before do
            notification.target_status.update(visibility: :direct)
          end

          it 'returns true' do
            expect(subject.filter?).to be true
          end

          context 'when the message chain is initiated by recipient, but sender is not mentioned' do
            before do
              original_status = Fabricate(:status, account: notification.account, visibility: :direct)
              notification.target_status.update(thread: original_status)
            end

            it 'returns true' do
              expect(subject.filter?).to be true
            end
          end

          context 'when the message chain is initiated by recipient, and sender is mentioned' do
            before do
              original_status = Fabricate(:status, account: notification.account, visibility: :direct)
              notification.target_status.update(thread: original_status)
              Fabricate(:mention, status: original_status, account: notification.from_account)
            end

            it 'returns false' do
              expect(subject.filter?).to be false
            end
          end

          context 'when the sender is mentioned in an unrelated message chain' do
            before do
              original_status = Fabricate(:status, visibility: :direct)
              intermediary_status = Fabricate(:status, visibility: :direct, thread: original_status)
              notification.target_status.update(thread: intermediary_status)
              Fabricate(:mention, status: original_status, account: notification.from_account)
            end

            it 'returns true' do
              expect(subject.filter?).to be true
            end
          end
        end
      end

      context 'with bot policies' do
        let(:bot_sender) { Fabricate(:account, bot: true) }
        let(:human_sender) { Fabricate(:account, bot: false) }
        let(:original_status) { Fabricate(:status) }
        let(:recipient) { Fabricate(:account) }

        def reblog_notification(from)
          activity = Fabricate(:status, account: from, reblog: original_status)
          Fabricate(:notification, type: :reblog, activity: activity, from_account: from, account: recipient)
        end

        before do
          recipient.create_notification_policy!(
            for_not_following: :accept,
            for_not_followers: :accept,
            for_new_accounts: :accept,
            for_private_mentions: :accept,
            for_limited_accounts: :accept,
            for_bots: bots_policy
          )
        end

        context 'when recipient is dropping bots' do
          let(:bots_policy) { :drop }

          it 'does not filter bot reblogs' do
            notification = reblog_notification(bot_sender)
            expect(described_class.new(notification).filter?).to be false
          end
        end

        context 'when recipient is filtering bots' do
          let(:bots_policy) { :filter }

          it 'filters bot reblogs' do
            notification = reblog_notification(bot_sender)
            expect(described_class.new(notification).filter?).to be true
          end

          it 'keeps human reblogs' do
            notification = reblog_notification(human_sender)
            expect(described_class.new(notification).filter?).to be false
          end
        end

        context 'when recipient is accepting bots' do
          let(:bots_policy) { :accept }

          it 'does not filter bot reblogs' do
            notification = reblog_notification(bot_sender)
            expect(described_class.new(notification).filter?).to be false
          end
        end
      end
    end
  end
end
