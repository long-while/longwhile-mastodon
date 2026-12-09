# frozen_string_literal: true

module SettingsMenuHelper
  def settings_embedded?
    request.headers['Sec-Fetch-Dest'] == 'iframe'
  end

  def settings_link_target(key)
    '_top' if settings_embedded? && SettingsMenu::EXTERNAL_KEYS.include?(key&.to_sym)
  end

  def settings_parent_path
    @settings_parent_path ||= begin
      parent = settings_parent_pages[active_navigation_item_key(level: 1)]
      parent.nil? || parent == request.path ? settings_path : parent
    end
  end

  def settings_sub_page?
    settings_parent_path != settings_path
  end

  def settings_menu_children(key)
    group = active_navigation_item_container(level: 1)&.items&.find { |item| item.key == key }
    group&.sub_navigation&.items || []
  end

  def settings_menu_row(name, url, key:, **link_options)
    parts = [name, settings_menu_chevron(key)]

    link_to(safe_join(parts.compact), url, class: 'settings-menu__link', target: settings_link_target(key), **link_options)
  end

  def settings_menu_chevron(key)
    return if SettingsMenu::ACTION_KEYS.include?(key&.to_sym)

    icon = SettingsMenu::EXTERNAL_KEYS.include?(key&.to_sym) ? 'arrow-up-right' : 'chevron-right'
    tabler_icon(icon, class: 'settings-chevron')
  end

  private

  def settings_parent_pages
    {
      security: settings_account_menu_path,
      admin: settings_admin_menu_path,
      display: settings_display_path,
    }
  end
end
