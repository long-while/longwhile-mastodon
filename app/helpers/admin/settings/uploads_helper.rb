# frozen_string_literal: true

module Admin::Settings::UploadsHelper
  PREVIEW_STYLES = {
    thumbnail: :'@1x',
    favicon: '48',
    app_icon: '48',
  }.freeze

  DEFAULT_ASSETS = {
    thumbnail: 'images/preview.png',
    favicon: BundledIcons::FAVICON_ASSET,
  }.freeze

  DEFAULT_APP_ICON_SIZE = 180

  def site_upload_preview_url(upload)
    return if upload.nil? || !upload.persisted? || upload.changed?

    style = PREVIEW_STYLES[upload.var.to_sym]
    style ? upload.file.url(style) : upload.file.url
  end

  def site_upload_default_url(var)
    return bundled_app_icon_path(size: DEFAULT_APP_ICON_SIZE, v: BundledIcons.app_icon_version) if var.to_s == 'app_icon'

    path = site_upload_default_asset(var)
    frontend_asset_path(path) if path
  end

  def wordmark_input_data
    width, height = SiteUpload::WORDMARK_SIZE
    scope = 'activerecord.errors.models.site_upload.attributes.file'

    {
      expected_width: width,
      expected_height: height,
      tolerance: SiteUpload::WORDMARK_TOLERANCE,
      allowed_types: SiteUpload::WORDMARK_MIME_TYPES.join(','),
      type_error: t("#{scope}.wordmark_content_type"),
      size_error: t("#{scope}.wordmark_dimensions", width: width, height: height, tolerance: SiteUpload::WORDMARK_TOLERANCE, actual: '{actual}'),
    }
  end

  def site_upload_default_asset(var)
    return DEFAULT_ASSETS[var.to_sym] unless SiteUpload::WORDMARK_VARS.include?(var.to_s)

    "images/logos/#{var.to_s.sub('wordmark', 'logo')}.png"
  end
end
