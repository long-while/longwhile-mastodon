# frozen_string_literal: true

require 'rails_helper'

RSpec.describe ErrorPagesHelper do
  describe '#error_back_path' do
    it 'returns the path and query of a same-host referer' do
      request.headers['Referer'] = "http://#{request.host}/auth/sign_in?foo=bar"

      expect(helper.error_back_path).to eq '/auth/sign_in?foo=bar'
    end

    it 'ignores a referer from another host' do
      request.headers['Referer'] = 'https://evil.example/auth/sign_in'

      expect(helper.error_back_path).to be_nil
    end

    it 'ignores a missing or malformed referer' do
      expect(helper.error_back_path).to be_nil

      request.headers['Referer'] = 'http://[bad'
      expect(helper.error_back_path).to be_nil
    end
  end

  describe '#error_page_site_title' do
    it 'uses the configured site title' do
      Setting.site_title = '한참'

      expect(helper.error_page_site_title).to eq '한참'
    end
  end
end
