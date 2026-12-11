# frozen_string_literal: true

class MultiAccounts::EntriesController < ApplicationController
  include MultiAccountSameOriginConcern

  before_action :authenticate_user!
  before_action :require_same_origin_navigation!
  before_action :require_multi_account_client!

  def show
    state = SecureRandom.uuid
    nonce = SecureRandom.uuid
    config = Rails.configuration.x.multi_account

    mode = MultiAccounts::StateStore::MODES.include?(params[:mode]) ? params[:mode] : MultiAccounts::StateStore::DEFAULT_MODE

    MultiAccounts::StateStore.store!(
      state: state,
      nonce: nonce,
      user_id: current_user.id,
      redirect_uri: config[:redirect_uri],
      mode: mode
    )

    session[MultiAccounts::StateStore::SESSION_BINDING_KEY] = state

    force_login = ActiveModel::Type::Boolean.new.cast(params.fetch(:force_login, true))

    authorization_params = {
      client_id: config[:client_id],
      redirect_uri: config[:redirect_uri],
      response_type: 'code',
      scope: config_fetch_scopes,
      state: state,
    }
    authorization_params[:prompt] = 'login' if force_login

    authorization_url = oauth_authorization_server_url(authorization_params)

    render json: {
      authorize_url: authorization_url,
      state: state,
      nonce: nonce,
      mode: mode,
    }
  end

  private

  def require_multi_account_client!
    client_id = Rails.configuration.x.multi_account[:client_id]
    return if client_id.present? && Doorkeeper::Application.exists?(uid: client_id)

    Rails.logger.error(
      'Multi-account OAuth client is not configured (missing or unknown client_id). ' \
      'Run `RAILS_ENV=production bundle exec rails multi_accounts:ensure_client` and restart the service.'
    )

    render json: {
      error: I18n.t('multi_accounts.errors.app_unavailable', locale: :ko),
    }, status: :service_unavailable
  end

  def config_fetch_scopes
    config_scopes = Rails.configuration.x.multi_account[:scopes]
    return config_scopes if config_scopes.present?

    # Default multi-account scopes if not overridden
    'read write follow push'
  end

  def oauth_authorization_server_url(params)
    uri = URI(root_url)
    uri.path = '/oauth/authorize'
    uri.query = params.to_query
    uri.to_s
  end
end
