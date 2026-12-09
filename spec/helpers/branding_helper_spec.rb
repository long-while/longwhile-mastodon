# frozen_string_literal: true

require 'rails_helper'

RSpec.describe BrandingHelper do
  describe '#render_logo' do
    it 'renders the wordmark with the theme-swappable class' do
      html = helper.render_logo

      expect(html).to include('logo_dark')
      expect(html).to include('logo logo--wordmark')
      expect(html).to_not include('logo--icon')
    end

    it 'adds a placement modifier when asked' do
      expect(helper.render_logo(:sidebar)).to include('logo logo--wordmark logo--sidebar')
    end

    it 'uses the site title as alt text' do
      Setting.site_title = '한참'

      expect(helper.render_logo).to include('alt="한참"')
    end
  end

  describe '#logo_as_symbol' do
    it 'renders the wordmark for both the old icon and wordmark versions' do
      expect(helper.logo_as_symbol(:icon)).to include('logo_dark')
      expect(helper.logo_as_symbol(:wordmark)).to include('logo_dark')
    end
  end
end
