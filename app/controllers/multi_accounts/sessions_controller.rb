# frozen_string_literal: true

class MultiAccounts::SessionsController < ApplicationController
  include MultiAccountSameOriginConcern
  include MultiAccountFlowResidueConcern

  skip_before_action :verify_authenticity_token
  before_action :require_same_origin!

  def restore
    payload = params.require(:payload).permit(:state, :nonce)

    # consume! validates the nonce in constant time and deletes the state from Redis,
    # so a captured (state, nonce) pair cannot be replayed to re-issue a session.
    data = MultiAccounts::StateStore.consume_for_restore!(payload[:state], payload[:nonce])

    user = User.find_by(id: data[:user_id])

    unless user
      render json: { error: I18n.t('multi_accounts.errors.account_not_found', locale: :ko) }, status: :not_found
      return
    end

    if user.disabled? || user.account&.unavailable? || !user.active_for_authentication?
      render json: { error: I18n.t('multi_accounts.errors.account_unavailable', locale: :ko) }, status: :forbidden
      return
    end

    sign_in(:user, user)
    clear_multi_account_flow_residue!

    head :ok
  rescue MultiAccounts::StateStore::InvalidStateError
    render json: { error: I18n.t('multi_accounts.errors.state_expired', locale: :ko) }, status: :unauthorized
  rescue ActionController::ParameterMissing
    render json: { error: I18n.t('multi_accounts.errors.bad_request', locale: :ko) }, status: :bad_request
  rescue StandardError => e
    Rails.logger.error("Failed to restore multi-account session: #{e.message}")
    render json: { error: I18n.t('multi_accounts.errors.restore_failed', locale: :ko) }, status: :internal_server_error
  end
end
