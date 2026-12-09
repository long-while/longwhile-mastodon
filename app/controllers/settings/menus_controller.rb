# frozen_string_literal: true

class Settings::MenusController < Settings::BaseController
  skip_before_action :check_self_destruct!, only: :account
  skip_before_action :require_functional!, only: :account

  before_action :require_admin_menu!, only: :admin

  def account
    @menu = :security
    render :show
  end

  def admin
    @menu = :admin
    render :show
  end

  private

  def require_admin_menu!
    forbidden unless current_user.can?(*SettingsMenu::ADMIN_PERMISSIONS)
  end
end
