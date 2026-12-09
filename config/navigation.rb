# frozen_string_literal: true

SimpleNavigation::Configuration.run do |navigation|
  self_destruct = SelfDestructHelper.self_destruct?

  navigation.items do |n|
    n.item :web, safe_join([tabler_icon('chevron-left'), t('settings.back')]), root_path

    n.item :software_updates,
           safe_join(
             SoftwareUpdate.urgent_pending? ? [tabler_icon('alert-triangle'), t('admin.critical_update_pending')] : [tabler_icon('download'), t('admin.update_available')]
           ),
           admin_software_updates_path,
           html: { class: SoftwareUpdate.urgent_pending? || SoftwareDeprecation.current&.unsupported? ? 'warning' : nil },
           if: -> { Rails.configuration.x.mastodon.software_update_url.present? && current_user.can?(:view_devops) && SoftwareUpdate.pending? }

    n.item :profile, safe_join([tabler_icon('user'), t('settings.profile')]), settings_profile_path, if: -> { current_user.functional? && !self_destruct }, highlights_on: %r{/settings/profile}

    n.item :display, safe_join([tabler_icon('palette'), t('settings.preferences')]), settings_display_path, if: -> { current_user.functional? && !self_destruct }, highlights_on: %r{/settings/display|^/filters} do |s|
      s.item :filters, safe_join([tabler_icon('filter'), t('filters.index.title')]), filters_path, highlights_on: %r{^/filters}
    end

    n.item :notifications, safe_join([tabler_icon('bell'), t('settings.notifications')]), settings_notifications_path, if: -> { current_user.functional? && !self_destruct }, highlights_on: %r{/settings/notifications}

    n.item :security, safe_join([tabler_icon('user-circle'), t('settings.account')]), settings_account_menu_path,
           highlights_on: %r{^/settings/account\b|^/auth|/settings/delete|/settings/login_activities|/settings/two_factor_authentication|/settings/otp_authentication|/settings/security_keys|/settings/applications|/settings/multi_accounts|/settings/export|/statuses_cleanup|^/disputes} do |s|
      s.item :password, safe_join([tabler_icon('lock'), t('settings.account_settings')]), edit_user_registration_path, highlights_on: %r{^/auth|^/disputes}
      s.item :login_activities, safe_join([tabler_icon('history'), t('settings.login_devices')]), settings_login_activities_path, highlights_on: %r{/settings/login_activities}
      s.item :multi_accounts, safe_join([tabler_icon('link'), t('settings.multi_accounts')]), settings_multi_accounts_path, highlights_on: %r{/settings/multi_accounts}
      s.item :follow_cleanup, safe_join([tabler_icon('user-minus'), t('settings.follow_cleanup')]), '/follow_cleanup', if: -> { current_user.functional? && !self_destruct }
      s.item :development, safe_join([tabler_icon('code'), t('settings.development')]), settings_applications_path, highlights_on: %r{/settings/applications}, if: -> { !self_destruct }
      s.item :statuses_cleanup, safe_join([tabler_icon('hourglass'), t('settings.statuses_cleanup')]), statuses_cleanup_path, if: -> { current_user.functional_or_moved? && !self_destruct }
      s.item :export, safe_join([tabler_icon('cloud-download'), t('settings.export')]), settings_export_path, highlights_on: %r{/settings/export}
      s.item :delete, safe_join([tabler_icon('trash-x'), t('settings.delete')]), settings_delete_path, highlights_on: %r{/settings/delete}
    end

    n.item :user_invites, safe_join([tabler_icon('user-plus'), t('invites.title')]), invites_path, highlights_on: %r{^/invites}, if: -> { current_user.can?(:invite_users) && current_user.functional? && !self_destruct }

    n.item :admin, safe_join([tabler_icon('settings'), t('admin.title')]), settings_admin_menu_path, highlights_on: %r{^/settings/admin\b|^/admin}, if: -> { current_user.can?(*SettingsMenu::ADMIN_PERMISSIONS) && !self_destruct } do |s|
      s.item :settings, safe_join([tabler_icon('adjustments-horizontal'), t('admin.settings.title')]), admin_settings_path, highlights_on: %r{/admin/settings}, if: -> { current_user.can?(:manage_settings) }
      s.item :accounts, safe_join([tabler_icon('users-group'), t('admin.accounts.title')]), admin_accounts_path(origin: 'local'), highlights_on: %r{/admin/accounts|admin/account_moderation_notes|/admin/pending_accounts|/admin/users}, if: -> { current_user.can?(:manage_users) }
      s.item :direct_messages, safe_join([tabler_icon('mail'), t('admin.direct_messages.title')]), admin_direct_messages_path, highlights_on: %r{/admin/direct_messages}, if: -> { current_user.can?(:view_direct_messages) }
      s.item :roles, safe_join([tabler_icon('id-badge-2'), t('admin.roles.title')]), admin_roles_path, highlights_on: %r{/admin/roles}, if: -> { current_user.can?(:manage_roles) }
      s.item :announcements, safe_join([tabler_icon('speakerphone'), t('admin.announcements.title')]), admin_announcements_path, highlights_on: %r{/admin/announcements}, if: -> { current_user.can?(:manage_announcements) }
      s.item :custom_emojis, safe_join([tabler_icon('mood-smile'), t('admin.custom_emojis.title')]), admin_custom_emojis_path, highlights_on: %r{/admin/custom_emojis}, if: -> { current_user.can?(:manage_custom_emojis) }
      s.item :reports, safe_join([tabler_icon('flag'), t('admin.reports.title')]), admin_reports_path, highlights_on: %r{/admin/reports|admin/report_notes}, if: -> { current_user.can?(:manage_reports) }
      s.item :dashboard, safe_join([tabler_icon('gauge'), t('admin.dashboard.title')]), admin_dashboard_path, if: -> { current_user.can?(:view_dashboard) }
    end

    n.item :logout, safe_join([tabler_icon('logout'), t('auth.logout')]), destroy_user_session_path, link_html: { 'data-method' => 'delete', 'data-confirm' => t('settings.menu.logout_confirm') }
  end
end
