# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Rack::Attack throttled responder' do
  def respond_to(path, accept)
    env = Rack::MockRequest.env_for(
      path,
      'HTTP_ACCEPT' => accept,
      'rack.attack.match_data' => { limit: 5, period: 300 }
    )
    Rack::Attack.throttled_responder.call(Rack::Attack::Request.new(env))
  end

  it 'answers form posts with a short Korean page and keeps status and headers' do
    status, headers, body = respond_to('/auth/sign_in', 'text/html,application/xhtml+xml')

    expect(status).to eq 429
    expect(headers).to include('X-RateLimit-Limit' => '5', 'X-RateLimit-Remaining' => '0')
    expect(headers['Content-Type']).to start_with('text/html')
    expect(headers['Retry-After'].to_i).to be_between(1, 300)
    expect(body.join).to include('분 뒤에 다시 시도해 주세요')
  end

  it 'keeps JSON for the API with a Korean message' do
    status, headers, body = respond_to('/api/v1/accounts', 'text/html')

    expect(status).to eq 429
    expect(headers['Content-Type']).to eq 'application/json'
    expect(JSON.parse(body.join)).to eq('error' => I18n.t('api_errors.too_many_requests', locale: :ko))
  end
end
