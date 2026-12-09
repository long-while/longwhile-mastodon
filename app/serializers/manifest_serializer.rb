# frozen_string_literal: true

class ManifestSerializer < ActiveModel::Serializer
  include InstanceHelper
  include RoutingHelper
  include ActionView::Helpers::TextHelper

  SHORTCUTS = [
    { name: '새 게시물', url: '/publish' },
    { name: '알림', url: '/notifications' },
  ].freeze
  MESSAGES_SHORTCUT = { name: '채팅', url: '/messages' }.freeze

  attributes :id, :name, :short_name, :lang,
             :icons, :theme_color, :background_color,
             :display, :start_url, :scope,
             :share_target, :shortcuts,
             :prefer_related_applications

  def id
    # This is set to `/home` because that was the old value of `start_url` and
    # thus the fallback ID computed by Chrome:
    # https://developer.chrome.com/blog/pwa-manifest-id/
    '/home'
  end

  def name
    object.title
  end

  def short_name
    object.short_title
  end

  def lang
    'ko'
  end

  def icons
    SiteUpload::ANDROID_ICON_SIZES.map do |size|
      {
        src: app_icon_url_for(size),
        sizes: "#{size}x#{size}",
        type: 'image/png',
        purpose: 'any',
      }
    end
  end

  def theme_color
    Themes.color_for(site_theme)
  end

  def background_color
    Themes.color_for(site_theme)
  end

  def display
    'standalone'
  end

  def start_url
    '/'
  end

  def scope
    '/'
  end

  def share_target
    {
      url_template: 'share?title={title}&text={text}&url={url}',
      action: 'share',
      method: 'GET',
      enctype: 'application/x-www-form-urlencoded',
      params: {
        title: 'title',
        text: 'text',
        url: 'url',
      },
    }
  end

  def shortcuts
    Mastodon::DmChat.enabled? ? [*SHORTCUTS, MESSAGES_SHORTCUT] : SHORTCUTS
  end

  def prefer_related_applications
    false
  end

  private

  def site_theme
    theme = Setting.theme
    Themes.instance.names.include?(theme) ? theme : 'default'
  end
end
