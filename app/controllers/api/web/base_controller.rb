# frozen_string_literal: true

class Api::Web::BaseController < Api::BaseController
  protect_from_forgery with: :exception

  rescue_from ActionController::InvalidAuthenticityToken do
    render json: { error: ApiErrors.message(:csrf) }, status: 422
  end
end
