# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'GET /webapp-qr' do
  it 'serves a cacheable SVG QR code of the site address without a session' do
    get '/webapp-qr'

    expect(response).to have_http_status(200)
    expect(response.media_type).to eq 'image/svg+xml'
    expect(response.body).to start_with('<?xml').and include('<svg')
    expect(response.headers['Cache-Control']).to include('public')
    expect(response.cookies).to be_empty
  end

  it 'encodes the configured site address, not the request host' do
    allow(RQRCode::QRCode).to receive(:new).and_call_original
    expected = "#{Rails.configuration.x.use_https ? 'https' : 'http'}://#{Rails.configuration.x.web_domain}/"

    get '/webapp-qr', headers: { 'Host' => 'attacker.example' }

    expect(RQRCode::QRCode).to have_received(:new).with(expected)
  end
end
