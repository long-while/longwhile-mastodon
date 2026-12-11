# frozen_string_literal: true

module ErrorPagesHelper
  def error_page_site_title
    Setting.site_title.presence || Setting.default_settings['site_title']
  rescue ActiveRecord::ActiveRecordError
    Setting.default_settings['site_title']
  end

  def error_back_path
    referer = request&.referer
    return if referer.blank?

    uri = URI.parse(referer)
    return unless uri.host == request.host && uri.path.start_with?('/') && !uri.path.start_with?('//')

    [uri.path, uri.query].compact.join('?')
  rescue URI::InvalidURIError
    nil
  end
end
