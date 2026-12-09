# frozen_string_literal: true

class Api::Web::LayoutsController < Api::Web::BaseController
  before_action :require_user!

  def update
    advanced = parsed_advanced_layout

    if advanced.nil?
      render json: { error: 'advanced_layout must be true or false' }, status: 422
      return
    end

    current_user.settings['web.advanced_layout'] = advanced
    current_user.save!

    render json: { advanced_layout: current_user.setting_advanced_layout }
  end

  private

  def parsed_advanced_layout
    case params[:advanced_layout]
    when true, 'true' then true
    when false, 'false' then false
    end
  end
end
