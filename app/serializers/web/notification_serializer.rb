# frozen_string_literal: true

class Web::NotificationSerializer < ActiveModel::Serializer
  include RoutingHelper
  include ActionView::Helpers::TextHelper
  include ActionView::Helpers::SanitizeHelper

  attributes :access_token, :preferred_locale, :notification_id,
             :notification_type, :icon, :title, :body,
             :account_id, :dm_room_id, :direct

  def access_token
    current_push_subscription.associated_access_token
  end

  def preferred_locale
    Web::PushNotificationWorker::PUSH_LOCALE.to_s
  end

  def notification_id
    object.id
  end

  def notification_type
    object.type
  end

  def account_id
    object.account_id.to_s
  end

  def dm_room_id
    object.target_status&.conversation&.dm_room_id&.to_s
  end

  def direct
    object.target_status&.direct_visibility? || false
  end

  def icon
    full_asset_url(object.from_account.avatar_static_url)
  end

  def title
    I18n.t("notification_mailer.#{title_key}.subject",
           name: object.from_account.display_name.presence || object.from_account.username,
           locale: Web::PushNotificationWorker::PUSH_LOCALE)
  end

  def body
    truncate(body_text, length: 140, escape: false) # Do not encode entities, since this value will not be used in HTML
  end

  private

  def title_key
    object.type == :mention && direct ? 'direct' : object.type
  end

  def body_text
    status = object.target_status
    return plain_spoiler(status.spoiler_text) if status&.spoiler_text.present?
    return FormattingHelper.extract_status_plain_text(status) if status
    return '' if object.type == :announcement && object.announcement_expects_status?
    return TextFormatter.plain_text(object.activity.text) if object.activity.is_a?(Announcement)

    PlainTextFormatter.new(object.from_account.note, object.from_account.local?).to_s
  end

  def plain_spoiler(text)
    HTMLEntities.new.decode(strip_tags(text).to_str)
  end
end
