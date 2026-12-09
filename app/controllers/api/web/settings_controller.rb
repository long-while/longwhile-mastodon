# frozen_string_literal: true

class Api::Web::SettingsController < Api::Web::BaseController
  before_action :require_user!
  before_action :set_setting

  def update
    @setting.update!(data: incoming_data)
    render_empty
  end

  private

  def incoming_data
    data = params[:data]
    return data unless data.is_a?(ActionController::Parameters)

    incoming = Form::NotificationSettings.protect_from_stale_client(@setting.data, data.to_unsafe_h.to_h)
    keep_webapp_installed_mark(@setting.data, incoming)
  end

  def keep_webapp_installed_mark(stored, incoming)
    stored_pwa = stored.is_a?(Hash) ? stored['pwa'] : nil
    mark = stored_pwa.is_a?(Hash) ? stored_pwa['installedAt'] : nil
    return incoming if mark.blank? || !incoming.is_a?(Hash)

    incoming_pwa = incoming['pwa'].is_a?(Hash) ? incoming['pwa'] : {}
    return incoming if incoming_pwa['installedAt'].present?

    incoming.merge('pwa' => incoming_pwa.merge('installedAt' => mark))
  end

  def set_setting
    @setting = ::Web::Setting.where(user: current_user).first_or_initialize(user: current_user)
  end
end
