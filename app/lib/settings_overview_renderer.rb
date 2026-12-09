# frozen_string_literal: true

class SettingsOverviewRenderer < SimpleNavigation::Renderer::Base
  HIDDEN_KEYS = %i(web).freeze

  def render(item_container)
    rows = safe_join(rows_for(item_container.items).map { |item, parent| render_row(item, parent) })

    content_tag(:section, content_tag(:ul, rows, class: 'settings-overview__list'), class: 'settings-overview__group')
  end

  private

  def rows_for(items)
    shown(items).flat_map do |item|
      [[item, nil], *shown(item.sub_navigation&.items).map { |child| [child, item] }]
    end
  end

  def shown(items)
    Array(items).reject { |item| HIDDEN_KEYS.include?(item.key) }
  end

  def render_row(item, parent)
    content_tag(:li, row_for(item), class: row_class(item, parent), hidden: parent.present?, data: search_data(item, parent))
  end

  def row_for(item)
    options = link_options_for(item).except(:class)
    options[:class] = 'settings-overview__link'
    options[:aria] = { current: 'page' } if item.selected?
    options[:target] = helpers.settings_link_target(item.key) if helpers.settings_link_target(item.key)

    match = content_tag(:span, '', class: 'settings-overview__match', hidden: true)

    link_to(safe_join([item.name, match, helpers.settings_menu_chevron(item.key)].compact), item.url, options)
  end

  def search_data(item, parent)
    parent_name = parent && helpers.strip_tags(parent.name).strip

    {
      settings_search_labels: SettingsSearchIndex.labels_for(item.key).to_json,
      settings_search_words: [parent_name, *SettingsSearchIndex.words_for(item.key)].compact.join(' '),
    }
  end

  def row_class(item, parent)
    classes = ['settings-overview__item']
    classes << 'settings-overview__item--child' if parent
    classes << 'settings-overview__item--active' if parent.nil? && item.selected?
    classes << 'settings-overview__item--danger' if SettingsMenu::DANGER_KEYS.include?(item.key)
    classes.join(' ')
  end

  def safe_join(parts)
    helpers.safe_join(parts)
  end

  def helpers
    adapter.context_for_eval
  end
end
