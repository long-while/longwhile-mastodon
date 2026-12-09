# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Bundled icons' do
  def png_dimensions(bytes)
    bytes.byteslice(16, 8).unpack('NN')
  end

  describe 'GET /app-icons/:size.png' do
    it 'shrinks the source to every size the head and the manifest ask for' do
      SiteUpload::APP_ICON_SIZES.each do |size|
        get "/app-icons/#{size}.png"

        expect(response).to have_http_status(200)
        expect(response.media_type).to eq 'image/png'
        expect(png_dimensions(response.body)).to eq [size, size]
      end
    end

    it 'caches the current version for a year and anything else briefly' do
      get "/app-icons/192.png?v=#{BundledIcons.app_icon_version}"
      expect(response.headers['Cache-Control']).to include("max-age=#{1.year.to_i}", 'public', 'immutable')

      get '/app-icons/192.png'
      expect(response.headers['Cache-Control']).to include('max-age=3600', 'public')
      expect(response.headers['Cache-Control']).to_not include('immutable')
    end

    it 'refuses sizes nobody asks for, so the server cannot be made to render arbitrary images' do
      get '/app-icons/100.png'

      expect(response).to have_http_status(404)
    end
  end

  describe 'GET /favicon.ico' do
    it 'wraps the bundled favicon PNG in an ICO container' do
      get '/favicon.ico'

      source = File.binread(BundledIcons::FAVICON_SOURCE)
      width, height = png_dimensions(source)

      expect(response).to have_http_status(200)
      expect(response.media_type).to eq 'image/vnd.microsoft.icon'
      expect(response.body.byteslice(0, 6).unpack('v3')).to eq [0, 1, 1]
      expect(response.body.byteslice(6, 16).unpack('C4v2V2')).to eq [width, height, 0, 0, 1, 32, source.bytesize, 22]
      expect(response.body.byteslice(22..)).to eq source
    end
  end

  describe 'the page head and the manifest' do
    it 'point at the bundled images when nothing is uploaded' do
      Fabricate(:account, username: 'alice')

      get '/@alice'

      head = response.parsed_body.at('head')
      version = BundledIcons.app_icon_version

      expect(head.search('link[rel=icon]').pluck('href')).to contain_exactly(match(%r{/favicon-[^/]+\.png\z}))
      expect(head.search('link[rel=apple-touch-icon]').pluck('href'))
        .to eq(SiteUpload::APPLE_ICON_SIZES.map { |size| "/app-icons/#{size}.png?v=#{version}" })
      expect(head.search('link[rel=mask-icon]')).to be_empty

      get '/manifest'

      expect(response.parsed_body['icons'].pluck('src'))
        .to eq(SiteUpload::ANDROID_ICON_SIZES.map { |size| "#{root_url}app-icons/#{size}.png?v=#{version}" })
    end

    it 'prefer the uploaded app icon' do
      app_icon = Fabricate(:site_upload, var: 'app_icon')

      get '/manifest'

      expect(response.parsed_body['icons'].pick('src')).to end_with(app_icon.file.url('36'))
    end
  end
end
