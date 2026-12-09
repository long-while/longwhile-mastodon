# frozen_string_literal: true

module MultiAccountFlowResidueConcern
  extend ActiveSupport::Concern

  private

  def clear_multi_account_flow_residue!
    session.delete(:multi_account_return_to)
    session.delete(:multi_account_return_to_at)
    session.delete(MultiAccounts::StateStore::SESSION_BINDING_KEY)
    session.delete(:user_return_to) if multi_account_return_location?(session[:user_return_to])
  end

  def multi_account_return_location?(path)
    return false if path.blank?

    uri = Addressable::URI.parse(path)
    return true if uri.path.to_s.start_with?('/multi_accounts')
    return false unless uri.path == '/oauth/authorize'

    uri.query_values.to_h['client_id'] == Rails.configuration.x.multi_account[:client_id]
  rescue Addressable::URI::InvalidURIError
    false
  end
end
