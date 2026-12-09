# frozen_string_literal: true

class MultiAccounts::ReturnsController < ApplicationController
  include MultiAccountFlowResidueConcern
  include MultiAccountSameOriginConcern

  layout false

  after_action :set_script_nonce_directive

  def show
    expires_now
    clear_multi_account_flow_residue! if same_origin_navigation?
  end

  private

  def set_script_nonce_directive
    request.content_security_policy_nonce_directives = %w(script-src)
  end
end
