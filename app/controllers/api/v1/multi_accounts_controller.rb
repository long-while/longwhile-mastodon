# frozen_string_literal: true

class Api::V1::MultiAccountsController < Api::BaseController
  include Api::MultiAccountResponse

  DEFAULT_REFRESH_SCOPES = 'read write follow'

  MAX_REFRESH_TOKENS_PER_USER = 10

  skip_before_action :require_authenticated_user!, only: [:consume, :revoke_refresh_token]
  skip_before_action :require_not_suspended!, only: [:consume, :revoke_refresh_token]

  before_action :require_refresh_token_caller!, only: [:refresh_token]
  before_action :authorize_links_caller!, only: [:links]
  before_action :require_user!, only: [:links]

  def consume
    # NOTE: never log raw params here — payload contains the OAuth authorization_code,
    # state and nonce, all of which are live credentials.
    Rails.logger.debug { 'MultiAccountsController#consume called' }

    payload_params = params.require(:payload).permit(:state, :nonce, :authorization_code, :code_verifier)

    if payload_params[:authorization_code].blank? &&
       MultiAccounts::StateStore.callback_pending?(payload_params[:state], payload_params[:nonce])
      render json: { error: '계정 추가가 아직 끝나지 않았습니다.', code: 'multi_account_callback_pending' }, status: 409
      return
    end

    state_data = MultiAccounts::StateStore.consume!(
      payload_params[:state],
      payload_params[:nonce]
    )

    # Exchange authorization code for access token
    config = Rails.configuration.x.multi_account
    application = Doorkeeper::Application.find_by(uid: config[:client_id])

    unless application
      render json: { error: ma_error(:app_unavailable) }, status: 500
      return
    end

    client = Doorkeeper::OAuth::Client.new(application)
    authorization_code = payload_params[:authorization_code].presence || state_data[:callback_code]

    if payload_params[:authorization_code].blank? &&
       !MultiAccounts::CallbackGrant.issued_to?(authorization_code, warden.user(:user))
      render json: { error: ma_error(:state_expired) }, status: 401
      return
    end

    grant = authorization_code.present? ? Doorkeeper.config.access_grant_model.by_token(authorization_code) : nil

    unless grant
      render json: { error: ma_error(:state_expired) }, status: 401
      return
    end

    unless grant.application_id == application.id
      render json: { error: ma_error(:state_expired) }, status: 401
      return
    end

    authorization_request = Doorkeeper::OAuth::AuthorizationCodeRequest.new(
      Doorkeeper.config,
      grant,
      client,
      {
        redirect_uri: config[:redirect_uri],
        code_verifier: payload_params[:code_verifier],
      }.compact
    )

    token_response = authorization_request.authorize

    if token_response.is_a?(Doorkeeper::OAuth::ErrorResponse)
      error_body = token_response.body
      error_message = error_body[:error_description] || error_body[:error]
      Rails.logger.warn("Multi-account token exchange failed: #{error_message}")
      render json: { error: ma_error(token_exchange_error_key(error_body[:error])) }, status: token_response.status == :unauthorized ? :unauthorized : :bad_request
      return
    end

    access_token = token_response.token
    begin
      updates = {}
      updates[:multi_account] = true if access_token.respond_to?(:multi_account=)
      if MultiAccountConfig.refresh_flow_enabled?
        updates[:purpose] = 'multi_account_refresh' if access_token.respond_to?(:purpose=)
        updates[:long_lived] = true if access_token.respond_to?(:long_lived=)
      end
      access_token.update!(updates) if updates.present?
      Rails.logger.info("[MultiAccount] Token #{access_token.id} marked: multi_account=#{access_token.try(:multi_account)}, long_lived=#{access_token.try(:long_lived)}, purpose=#{access_token.try(:purpose)}")
    rescue => e
      Rails.logger.error("[MultiAccount] CRITICAL: Failed to mark token #{access_token&.id} with multi-account flags: #{e.message}")
      Rails.logger.error(e.backtrace&.first(5)&.join("\n"))
    end

    resource_owner =
      if Doorkeeper.config.polymorphic_resource_owner?
        access_token.resource_owner
      else
        User.find_by(id: access_token.resource_owner_id)
      end

    unless resource_owner
      render json: { error: ma_error(:account_not_found) }, status: 404
      return
    end

    account =
      if resource_owner.respond_to?(:account) && resource_owner.account
        resource_owner.account
      elsif resource_owner.is_a?(Account)
        resource_owner
      else
        Account.find_by(id: access_token.resource_owner_id)
      end

    unless account
      render json: { error: ma_error(:account_not_found) }, status: 404
      return
    end

    begin
      MultiAccountLink.link!(state_data&.dig(:user_id), account.user&.id)
    rescue MultiAccountLink::GroupTooLargeError => e
      Rails.logger.warn("[MultiAccount] Link group too large on consume: #{e.message}")
      access_token.revoke
      render json: { error: ma_error(:group_too_large, max: MultiAccountLink::MAX_GROUP_SIZE), code: 'multi_account_group_too_large' }, status: 422
      return
    rescue => e
      Rails.logger.error("[MultiAccount] Failed to link accounts on consume: #{e.class}: #{e.message}")
      access_token.revoke
      render json: { error: ma_error(:link_failed) }, status: 500
      return
    end

    render json: {
      token: access_token.token,
      account: self_account_json(account),
      scope: access_token.scopes.to_s,
      expires_at: access_token.expires_at&.iso8601,
      state: payload_params[:state],
      nonce: payload_params[:nonce],
    }
  rescue MultiAccounts::StateStore::InvalidStateError => e
    Rails.logger.warn("Multi-account invalid state error: #{e.message}")
    render json: { error: ma_error(:state_expired) }, status: 401
  rescue ActionController::ParameterMissing
    render json: { error: ma_error(:bad_request) }, status: 400
  rescue ActiveRecord::RecordNotFound => e
    Rails.logger.error("Multi-account consume error: #{e.message}")
    render json: { error: ma_error(:account_not_found) }, status: 404
  rescue => e
    Rails.logger.error("Multi-account consume error: #{e.message}")
    Rails.logger.error(e.backtrace.join("\n"))
    render json: { error: ma_error(:add_failed) }, status: 500
  end

  def refresh_token
    application = multi_account_application

    unless application
      Rails.logger.error('Multi-account application not found for refresh_token')
      render json: { error: ma_error(:app_unavailable) }, status: 404
      return
    end

    # Do not grant more than the caller already holds: derive the scopes from the
    # caller's bearer token when present so an API client cannot escalate a read-only
    # token into read/write/follow. Session-authenticated callers (no doorkeeper_token)
    # are already fully trusted and fall back to the default multi-account scopes.
    requested_scopes = doorkeeper_token&.scopes&.to_s.presence || DEFAULT_REFRESH_SCOPES

    token = issue_refresh_token!(application, requested_scopes)

    render json: {
      token: token.token,
      account: self_account_json(current_user.account),
      scope: token.scopes.to_s,
      expires_at: token.expires_in ? (token.created_at + token.expires_in).iso8601 : nil,
    }
  rescue => e
    Rails.logger.error("Multi-account token refresh failed: #{e.message}")
    Rails.logger.error(e.backtrace.join("\n"))
    render json: { error: ma_error(:refresh_failed) }, status: 500
  end

  def links
    user_ids = [current_user.id] | MultiAccountLink.peer_ids_of(current_user.id)
    account_ids = User.where(id: user_ids).pluck(:account_id).map(&:to_s)

    render json: { account_ids: account_ids }
  end

  def revoke_refresh_token
    value = params[:refresh_token]
    token = value.is_a?(String) && value.present? ? Doorkeeper::AccessToken.by_token(value) : nil
    token.revoke if token && !token.revoked? && revocable_switch_token?(token)

    head 204
  end

  private

  def ma_error(key, **)
    I18n.t(key, scope: 'multi_accounts.errors', locale: :ko, **)
  end

  def token_exchange_error_key(error)
    case error.to_s
    when 'invalid_grant' then :state_expired
    when 'invalid_client', 'unauthorized_client', 'invalid_redirect_uri' then :app_unavailable
    else :add_failed
    end
  end

  def authorize_links_caller!
    return doorkeeper_authorize!(:read) if doorkeeper_token

    render json: { error: ApiErrors.message(:unauthorized) }, status: 401 unless current_user
  end

  def revocable_switch_token?(token)
    token.long_lived_refresh? || Doorkeeper::AccessToken.multi_account_owned.exists?(id: token.id)
  end

  def multi_account_application
    client_id = Rails.configuration.x.multi_account[:client_id]
    return if client_id.blank?

    Doorkeeper::Application.find_by(uid: client_id)
  end

  def require_refresh_token_caller!
    unless current_user
      render json: { error: ApiErrors.message(:unauthorized) }, status: 401
      return
    end

    return if doorkeeper_token.nil?
    return if doorkeeper_token.application&.superapp?
    return if doorkeeper_token.try(:purpose) == MultiAccounts::RefreshService::SESSION_TOKEN_PURPOSE

    render json: { error: 'This endpoint is only available to the web interface' }, status: 403
  end

  def issue_refresh_token!(application, scopes)
    Doorkeeper::AccessToken.transaction do
      revoke_replaced_token!
      token = create_refresh_token!(application, scopes)
      trim_refresh_tokens!(application)
      token
    end
  end

  def revoke_replaced_token!
    value = params[:previous_token]
    return unless value.is_a?(String) && value.present?

    previous = Doorkeeper::AccessToken.by_token(value)
    return unless previous && !previous.revoked? && previous.resource_owner_id == current_user.id && revocable_switch_token?(previous)

    previous.revoke
  end

  def trim_refresh_tokens!(application)
    Doorkeeper::AccessToken
      .long_lived_refresh
      .not_revoked
      .where(application_id: application.id, resource_owner_id: current_user.id)
      .order(created_at: :desc, id: :desc)
      .offset(MAX_REFRESH_TOKENS_PER_USER)
      .each(&:revoke)
  end

  def create_refresh_token!(application, scopes)
    Doorkeeper::AccessToken.create!(
      application: application,
      resource_owner_id: current_user.id,
      scopes: scopes,
      expires_in: 10.years.to_i,
      multi_account: true,
      purpose: 'multi_account_refresh',
      long_lived: true
    )
  end
end
