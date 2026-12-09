# frozen_string_literal: true

class Settings::NotificationsController < Settings::PreferencesBaseController
  before_action :set_policy
  before_action :set_form

  def update
    @form.assign(notification_settings_params)

    ApplicationRecord.transaction do
      @form.save!
      current_user.update!(user_params)
    end

    redirect_to after_update_redirect_path, notice: I18n.t('generic.changes_saved_msg')
  rescue ActiveRecord::RecordInvalid
    flash.now[:alert] = I18n.t('settings.save_failed') if current_user.errors.empty?
    render :show
  end

  private

  def set_policy
    @policy = NotificationPolicy.find_or_initialize_by(account: current_account)
  end

  def set_form
    @form = Form::NotificationSettings.new(user: current_user, policy: @policy)
  end

  def user_params
    return {} if params[:user].blank?

    super
  end

  def notification_settings_params
    return {} if params[:notification_settings].blank?

    params.expect(notification_settings: Form::NotificationSettings::BOOLEAN_FIELDS)
  end

  def after_update_redirect_path
    settings_notifications_path
  end
end
