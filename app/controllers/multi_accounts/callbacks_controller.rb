# frozen_string_literal: true

class MultiAccounts::CallbacksController < ApplicationController
  APP_RETURN_PATH = '/home'

  layout false

  skip_before_action :verify_authenticity_token
  before_action :authenticate_user!

  content_security_policy do |p|
    # Allow inline scripts with nonce for postMessage functionality
    p.script_src :self, :unsafe_inline
  end

  after_action :set_script_nonce_directive

  def show
    @state = params.require(:state)
    data = MultiAccounts::StateStore.fetch(@state)

    if data.blank?
      render_error(error_text(:state_expired_popup))
      return
    end

    return handle_missing_code(data) if params[:code].blank?

    @code = params[:code]
    @broadcast = record_callback!

    return redirect_back_to_app if data[:mode] == 'redirect'

    assign_redirect_origin(data[:redirect_uri])
  rescue ActionController::ParameterMissing
    render_error(error_text(:add_failed_popup))
  rescue StandardError => e
    Rails.logger.error("Multi-account OAuth callback error: #{e.message}")
    Rails.logger.error(e.backtrace.join("\n"))
    render_error(error_text(:add_failed_popup))
  end

  private

  def bound_to_this_browser?
    bound_state = session[MultiAccounts::StateStore::SESSION_BINDING_KEY]
    bound_state.present? && ActiveSupport::SecurityUtils.secure_compare(bound_state.to_s, @state.to_s)
  end

  def record_callback!
    return false unless bound_to_this_browser?
    return false unless MultiAccounts::CallbackGrant.issued_to?(@code, warden.user(:user))
    return false unless MultiAccounts::StateStore.record_callback!(@state, @code) == true

    session.delete(MultiAccounts::StateStore::SESSION_BINDING_KEY)
    true
  end

  def redirect_back_to_app
    return redirect_to(APP_RETURN_PATH) if @broadcast

    render_error(error_text(:not_started_here))
  end

  def handle_missing_code(data)
    return redirect_to(multi_accounts_return_path) if data[:mode] == 'redirect' && bound_to_this_browser?

    render_error(error_text(params[:error] == 'access_denied' ? :cancelled : :add_failed_popup))
  end

  def assign_redirect_origin(redirect_uri)
    @redirect_origin =
      begin
        uri = Addressable::URI.parse(redirect_uri)
        uri.port && uri.port != uri.default_port ? "#{uri.scheme}://#{uri.host}:#{uri.port}" : "#{uri.scheme}://#{uri.host}"
      rescue Addressable::URI::InvalidURIError, TypeError
        nil
      end
  end

  def set_script_nonce_directive
    # Enable nonce for script-src to allow inline scripts
    request.content_security_policy_nonce_directives = %w(script-src)
  end

  def error_text(key)
    I18n.t(key, scope: 'multi_accounts.errors', locale: :ko)
  end

  def render_error(message)
    @error = message
    render :show, status: :bad_request
  end
end
