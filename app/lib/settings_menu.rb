# frozen_string_literal: true

module SettingsMenu
  ADMIN_PERMISSIONS = %i(
    view_dashboard manage_reports manage_settings manage_users manage_roles
    manage_announcements manage_custom_emojis view_direct_messages administrator
  ).freeze

  GROUPS = {
    security: { title: 'settings.account' },
    admin: { title: 'admin.title' },
  }.freeze

  EXTERNAL_KEYS = %i(follow_cleanup).freeze

  ACTION_KEYS = %i(logout).freeze

  DANGER_KEYS = %i(delete logout).freeze

  def self.group?(key)
    GROUPS.key?(key&.to_sym)
  end
end
