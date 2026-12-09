# frozen_string_literal: true

class Settings::OverviewController < Settings::BaseController
  skip_before_action :check_self_destruct!
  skip_before_action :require_functional!

  def show; end
end
