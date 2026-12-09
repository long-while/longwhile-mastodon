# frozen_string_literal: true

class BundledIconsController < ActionController::Base # rubocop:disable Rails/ApplicationController
  def app_icon
    size = params[:size].to_i
    return head(404) unless BundledIcons::APP_ICON_SIZES.include?(size)

    cache_app_icon
    send_data BundledIcons.app_icon_png(size), type: 'image/png', disposition: 'inline'
  end

  def favicon
    expires_in 1.day, public: true
    send_data BundledIcons.favicon_ico, type: 'image/vnd.microsoft.icon', disposition: 'inline'
  end

  private

  def cache_app_icon
    if params[:v] == BundledIcons.app_icon_version
      expires_in 1.year, public: true, immutable: true
    else
      expires_in 1.hour, public: true
    end
  end
end
