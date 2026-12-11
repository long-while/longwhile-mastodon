# frozen_string_literal: true

module ApiErrors
  LOCALE = :ko

  STATUS_KEYS = {
    400 => :bad_request,
    401 => :unauthorized,
    403 => :forbidden,
    404 => :not_found,
    406 => :bad_request,
    410 => :not_found,
    422 => :unprocessable,
    429 => :too_many_requests,
  }.freeze

  def self.message(key, **)
    I18n.t("api_errors.#{key}", locale: LOCALE, **)
  end

  def self.for_status(code)
    message(STATUS_KEYS.fetch(code, :unavailable))
  end
end
