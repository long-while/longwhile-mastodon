# frozen_string_literal: true

module NotificationSettingsHelper
  PUSH_STATUS_KEYS = %i(checking on working unsupported ios_tab denied no_worker no_key failed).freeze

  PUSH_ALERT_TYPES = Web::PushSubscription::WEB_APP_ALERTS

  def push_toggle_data
    subscription = current_session&.web_push_subscription

    {
      vapid_key: Rails.configuration.x.vapid.public_key.presence,
      server_endpoint: subscription&.endpoint,
      subscription_id: subscription&.id&.to_s,
      server_alerts: subscription ? REST::WebPushSubscriptionSerializer.new(subscription).alerts.to_json : nil,
      server_policy: subscription&.data&.dig('policy') || 'all',
      default_on_alerts: Web::PushSubscription::DEFAULT_ON_ALERTS.to_json,
      account_id: current_account&.id&.to_s,
      alert_types: Notification::TYPES.map(&:to_s).to_json,
      messages: PUSH_STATUS_KEYS.index_with { |key| t("notifications.push_status.#{key}") }.to_json,
    }
  end

  def push_alert_types
    PUSH_ALERT_TYPES
  end
end
