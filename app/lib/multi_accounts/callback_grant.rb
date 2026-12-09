# frozen_string_literal: true

module MultiAccounts
  module CallbackGrant
    def self.issued_to?(code, user)
      return false if code.blank? || user.nil?

      grant = Doorkeeper.config.access_grant_model.by_token(code)
      return false if grant.nil? || grant.revoked? || grant.expired?
      return false unless grant.application&.uid == Rails.configuration.x.multi_account[:client_id]

      grant.resource_owner_id == user.id
    end
  end
end
