# frozen_string_literal: true

require 'doorkeeper/grape/authorization_decorator'

class Rack::Attack
  class Request
    def authenticated_token
      return @authenticated_token if defined?(@authenticated_token)

      @authenticated_token = Doorkeeper::OAuth::Token.authenticate(
        Doorkeeper::Grape::AuthorizationDecorator.new(self),
        *Doorkeeper.configuration.access_token_methods
      )
    end

    def remote_ip
      @remote_ip ||= (@env['action_dispatch.remote_ip'] || ip).to_s
    end

    def throttleable_remote_ip
      @throttleable_remote_ip ||= begin
        ip = IPAddr.new(remote_ip)

        if ip.ipv6?
          ip.mask(64)
        else
          ip
        end
      end.to_s
    end

    def authenticated_user_id
      authenticated_token&.resource_owner_id
    end

    def authenticated_token_id
      authenticated_token&.id
    end

    def warden_user_id
      @env['warden']&.user&.id
    end

    def unauthenticated?
      !authenticated_user_id
    end

    def api_request?
      path.start_with?('/api')
    end

    def path_matches?(other_path)
      /\A#{Regexp.escape(other_path)}(\..*)?\z/ =~ normalized_path
    end

    def normalized_path
      @normalized_path ||= Rack::Utils.unescape_path(path).scrub.squeeze('/').chomp('/')
    end

    def web_request?
      !api_request?
    end

    def paging_request?
      params['page'].present? || params['min_id'].present? || params['max_id'].present? || params['since_id'].present?
    end

    # Only strings are normalized: `user[email][]=…` would otherwise raise inside
    # the throttle block and turn the request into a 500 instead of a 4xx.
    def normalized_email
      user_params = params['user']
      email = user_params['email'] if user_params.is_a?(Hash)

      CanonicalEmailBlock.canonicalize_email(email) if email.is_a?(String) && email.present?
    end
  end

  Rack::Attack.blocklist('deny from blocklist') do |req|
    IpBlock.blocked?(req.remote_ip)
  end


  throttle('throttle_authenticated_api', limit: 30000, period: 5.minutes) do |req|
    req.authenticated_user_id if req.api_request? && req.authenticated_user_id
  end

  throttle('throttle_per_token_api', limit: 30000, period: 5.minutes) do |req|
    req.authenticated_token_id if req.api_request? && req.authenticated_user_id
  end

  throttle('throttle_unauthenticated_api', limit: 300, period: 5.minutes) do |req|
    req.throttleable_remote_ip if req.api_request? && req.unauthenticated?
  end

  throttle('throttle_api_media', limit: 300, period: 30.minutes) do |req|
    req.authenticated_user_id if req.post? && req.path.match?(%r{\A/api/v\d+/media\z}i)
  end

  throttle('throttle_media_proxy', limit: 30, period: 10.minutes) do |req|
    req.throttleable_remote_ip if req.path.start_with?('/media_proxy')
  end

  throttle('throttle_status_preview/account', limit: 300, period: 5.minutes) do |req|
    req.authenticated_user_id if req.post? && req.path_matches?('/api/v1/statuses/preview')
  end

  throttle('throttle_status_search/account', limit: 120, period: 5.minutes) do |req|
    req.authenticated_user_id if req.get? && req.path_matches?('/api/v1/statuses/search')
  end

  throttle('throttle_status_search_short/account', limit: 15, period: 1.minute) do |req|
    next unless req.get? && req.path_matches?('/api/v1/statuses/search')

    query = req.params['q']
    req.authenticated_user_id if query.is_a?(String) && query.strip.length.between?(1, 2)
  end

  throttle('throttle_follow_cleanup/account', limit: 10, period: 5.minutes) do |req|
    req.authenticated_user_id if req.post? && req.path_matches?('/api/v1/follow_cleanup')
  end

  throttle('throttle_api_sign_up', limit: 5, period: 30.minutes) do |req|
    req.throttleable_remote_ip if req.post? && req.path == '/api/v1/accounts'
  end

  throttle('throttle_authenticated_paging', limit: 450, period: 15.minutes) do |req|
    req.authenticated_user_id if req.paging_request?
  end

  throttle('throttle_unauthenticated_paging', limit: 300, period: 15.minutes) do |req|
    req.throttleable_remote_ip if req.paging_request? && req.unauthenticated?
  end

  API_DELETE_REBLOG_REGEX = %r{\A/api/v1/statuses/\d+/unreblog\z}
  API_DELETE_STATUS_REGEX = %r{\A/api/v1/statuses/\d+\z}

  throttle('throttle_api_delete', limit: 30000, period: 30.minutes) do |req|
    req.authenticated_user_id if (req.post? && req.path.match?(API_DELETE_REBLOG_REGEX)) || (req.delete? && req.path.match?(API_DELETE_STATUS_REGEX))
  end

  throttle('throttle_oauth_application_registrations/ip', limit: 5, period: 10.minutes) do |req|
    req.throttleable_remote_ip if req.post? && req.path == '/api/v1/apps'
  end

  throttle('throttle_sign_up_attempts/ip', limit: 25, period: 5.minutes) do |req|
    req.throttleable_remote_ip if req.post? && req.path_matches?('/auth')
  end

  throttle('throttle_password_resets/ip', limit: 25, period: 5.minutes) do |req|
    req.throttleable_remote_ip if req.post? && req.path_matches?('/auth/password')
  end

  throttle('throttle_password_resets/email', limit: 5, period: 30.minutes) do |req|
    req.normalized_email if req.post? && req.path_matches?('/auth/password')
  end

  throttle('throttle_email_confirmations/ip', limit: 25, period: 5.minutes) do |req|
    req.throttleable_remote_ip if (req.post? && (req.path_matches?('/auth/confirmation') || req.path == '/api/v1/emails/confirmations')) || ((req.put? || req.patch?) && req.path_matches?('/auth/setup'))
  end

  throttle('throttle_email_confirmations/email', limit: 5, period: 30.minutes) do |req|
    if req.post? && req.path_matches?('/auth/confirmation')
      req.normalized_email
    elsif req.post? && req.path == '/api/v1/emails/confirmations'
      req.authenticated_user_id
    end
  end

  throttle('throttle_auth_setup/email', limit: 5, period: 10.minutes) do |req|
    req.normalized_email if (req.put? || req.patch?) && req.path_matches?('/auth/setup')
  end

  throttle('throttle_auth_setup/account', limit: 5, period: 10.minutes) do |req|
    req.warden_user_id if (req.put? || req.patch?) && req.path_matches?('/auth/setup')
  end

  throttle('throttle_login_attempts/ip', limit: 25, period: 5.minutes) do |req|
    req.throttleable_remote_ip if req.post? && req.path_matches?('/auth/sign_in')
  end

  throttle('throttle_login_attempts/email', limit: 25, period: 1.hour) do |req|
    req.session[:attempt_user_id] || req.normalized_email if req.post? && req.path_matches?('/auth/sign_in')
  end

  throttle('throttle_password_change/account', limit: 10, period: 10.minutes) do |req|
    req.warden_user_id if (req.put? || req.patch?) && (req.path_matches?('/auth') || req.path_matches?('/auth/password'))
  end

  throttle('throttle_multi_account_session/ip', limit: 25, period: 5.minutes) do |req|
    req.throttleable_remote_ip if req.post? && (req.path_matches?('/multi_accounts/session/restore') || req.path_matches?('/api/v1/multi_accounts/consume'))
  end

  throttle('throttle_multi_account_flow/ip', limit: 50, period: 5.minutes) do |req|
    req.throttleable_remote_ip if req.get? && (req.path_matches?('/multi_accounts/entry') || req.path_matches?('/multi_accounts/callback'))
  end

  throttled_html_page = lambda do |minutes|
    I18n.with_locale(ApiErrors::LOCALE) do
      ApplicationController.render(
        template: 'errors/throttled',
        layout: 'error',
        locals: { minutes: minutes },
        formats: [:html]
      )
    end
  rescue => e
    Rails.logger.warn "Throttled page render failed: #{e.class}: #{e.message}"
    message = ERB::Util.html_escape(I18n.t('errors.throttled', minutes: minutes, locale: :ko))
    "<!DOCTYPE html><html lang=\"ko\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head><body><p>#{message}</p><p><a href=\"/\">#{ERB::Util.html_escape(I18n.t('errors.go_home', locale: :ko))}</a></p></body></html>"
  end

  self.throttled_responder = lambda do |request|
    now        = Time.now.utc
    match_data = request.env['rack.attack.match_data']
    reset_in   = match_data[:period] - (now.to_i % match_data[:period])

    headers = {
      'Content-Type' => 'application/json',
      'X-RateLimit-Limit' => match_data[:limit].to_s,
      'X-RateLimit-Remaining' => '0',
      'X-RateLimit-Reset' => (now + reset_in).iso8601(6),
    }

    html_page = !request.path.start_with?('/api/') && request.get_header('HTTP_ACCEPT').to_s.include?('text/html')
    if html_page
      headers['Content-Type'] = 'text/html; charset=utf-8'
      headers['Retry-After'] = reset_in.to_s
      return [429, headers, [throttled_html_page.call([(reset_in / 60.0).ceil, 1].max)]]
    end

    [429, headers, [{ error: ApiErrors.message(:too_many_requests) }.to_json]]
  end
end
