# frozen_string_literal: true

module BrandingHelper
  def logo_as_symbol(_version = :wordmark)
    wordmark_logo_tag
  end

  def render_logo(modifier = nil)
    wordmark_logo_tag(alt: site_title, modifier: modifier)
  end

  def render_symbol(version = :icon)
    path = case version
           when :icon
             'logo-symbol-icon.svg'
           when :wordmark
             'logo-symbol-wordmark.svg'
           end

    render(file: Rails.root.join('app', 'javascript', 'images', path)).html_safe # rubocop:disable Rails/OutputSafety
  end

  private

  def wordmark_logo_tag(alt: nil, modifier: nil)
    classes = ['logo', 'logo--wordmark', modifier && "logo--#{modifier}"].compact
    content_tag(:img, nil, src: frontend_asset_path('images/logos/logo_dark.png'), alt: alt, class: classes)
  end
end
