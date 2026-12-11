# frozen_string_literal: true

module Api::ErrorHandling
  extend ActiveSupport::Concern

  included do
    rescue_from ActiveRecord::RecordInvalid, Mastodon::ValidationError do |e|
      render json: { error: e.to_s }, status: 422
    end

    rescue_from ActiveRecord::RecordNotUnique do
      render json: { error: ApiErrors.message(:duplicate) }, status: 422
    end

    rescue_from Date::Error do
      render json: { error: ApiErrors.message(:invalid_date) }, status: 422
    end

    rescue_from ActiveRecord::RecordNotFound do
      render json: { error: ApiErrors.message(:not_found) }, status: 404
    end

    rescue_from(*Mastodon::HTTP_CONNECTION_ERRORS, Mastodon::UnexpectedResponseError) do
      render json: { error: ApiErrors.message(:unavailable) }, status: 503
    end

    rescue_from OpenSSL::SSL::SSLError do
      render json: { error: ApiErrors.message(:unavailable) }, status: 503
    end

    rescue_from Mastodon::NotPermittedError do
      render json: { error: ApiErrors.message(:forbidden) }, status: 403
    end

    rescue_from Seahorse::Client::NetworkingError do |e|
      Rails.logger.warn "Storage server error: #{e}"
      render json: { error: ApiErrors.message(:unavailable) }, status: 503
    end

    rescue_from Mastodon::RaceConditionError, Stoplight::Error::RedLight do
      render json: { error: ApiErrors.message(:unavailable) }, status: 503
    end

    rescue_from Mastodon::RateLimitExceededError do
      render json: { error: ApiErrors.message(:too_many_requests) }, status: 429
    end

    rescue_from ActionController::ParameterMissing, Mastodon::InvalidParameterError do |e|
      Rails.logger.info "Bad request parameters: #{e.class}: #{e.message}"
      render json: { error: ApiErrors.message(:bad_request) }, status: 400
    end
  end
end
