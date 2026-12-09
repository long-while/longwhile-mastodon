# frozen_string_literal: true

module MultiAccountsHelper
  def revoke_link_label(token)
    date = l(token.created_at)
    return t('multi_accounts.revoke_label', date: date) if token.last_used_ip.blank?

    t('multi_accounts.revoke_label_with_ip', date: date, ip: token.last_used_ip)
  end

  def multi_account_redirect_flow_in_progress?
    url = session[:multi_account_return_to]
    marked_at = session[:multi_account_return_to_at]
    return false if url.blank? || marked_at.blank?
    return false if Time.now.utc.to_i - marked_at.to_i > MultiAccounts::StateStore::TTL.to_i

    state = Addressable::URI.parse(url).query_values.to_h['state']
    state.present? && MultiAccounts::StateStore.fetch(state)&.dig(:mode) == 'redirect'
  rescue Addressable::URI::InvalidURIError
    false
  end
end
