# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Admin::Settings::UploadsHelper do
  describe '#site_upload_preview_url' do
    it 'returns nothing for an upload that was never saved' do
      expect(helper.site_upload_preview_url(SiteUpload.new(var: 'favicon'))).to be_nil
    end

    it 'returns the stored image' do
      upload = Fabricate(:site_upload, var: 'mascot')

      expect(helper.site_upload_preview_url(upload)).to eq upload.file.url
    end

    it 'returns nothing while an unsaved replacement is attached' do
      upload = Fabricate(:site_upload, var: 'mascot')
      upload.file = attachment_fixture('600x400.png')

      expect(helper.site_upload_preview_url(upload)).to be_nil
    end
  end

  describe '#wordmark_input_data' do
    it 'hands the browser the same limits the model enforces' do
      expect(helper.wordmark_input_data)
        .to include(expected_width: 340, expected_height: 160, tolerance: 3, allowed_types: 'image/png,image/jpeg')
        .and include(size_error: include('{actual}'))
    end
  end

  describe '#site_upload_default_url' do
    it 'shows the app icon the server derives from the bundled source' do
      expect(helper.site_upload_default_url(:app_icon)).to eq "/app-icons/180.png?v=#{BundledIcons.app_icon_version}"
    end
  end

  describe '#site_upload_default_asset' do
    it 'points at the bundled image currently in use' do
      expect(helper.site_upload_default_asset(:favicon)).to eq 'images/favicon.png'
      expect(helper.site_upload_default_asset(:wordmark_light)).to eq 'images/logos/logo_light.png'
    end

    it 'uses the bundled logo for every theme' do
      Setting.theme = 'mastodon-bird-ui-dark'

      expect(helper.site_upload_default_asset(:wordmark_dark)).to eq 'images/logos/logo_dark.png'
    end
  end
end
