# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Client build marker' do
  let(:user)    { Fabricate(:user) }
  let(:token)   { Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: 'read') }
  let(:headers) { { 'Authorization' => "Bearer #{token.token}" } }
  let(:manifest) { Rails.root.join('tmp', "client_build_spec_#{Process.pid}.json") }

  before do
    File.write(manifest, '{"application.ts":{"file":"assets/application-aaaa.js"}}')
    allow(ClientBuild).to receive(:manifest_path).and_return(manifest.to_s)
    ClientBuild.reset!
  end

  after do
    FileUtils.rm_f(manifest)
    ClientBuild.reset!
  end

  describe 'GET /api/v1/client_build' do
    it 'returns the digest of the Vite manifest without caching' do
      get '/api/v1/client_build', headers: headers

      expect(response).to have_http_status(200)
      expect(response.parsed_body['build']).to eq(Digest::SHA256.file(manifest).hexdigest.first(16))
      expect(response.headers['Cache-Control']).to include('no-store')
    end

    it 'changes when the assets are rebuilt, without a restart' do
      get '/api/v1/client_build', headers: headers
      before_build = response.parsed_body['build']

      File.write(manifest, '{"application.ts":{"file":"assets/application-bbbb.js"}}')
      FileUtils.touch(manifest, mtime: 1.minute.from_now.to_time)

      get '/api/v1/client_build', headers: headers

      expect(response.parsed_body['build']).to be_present
      expect(response.parsed_body['build']).to_not eq(before_build)
    end

    it 'returns null when there is no manifest (dev server) so the app skips the check' do
      FileUtils.rm_f(manifest)
      allow(Mastodon::Version).to receive(:source_commit).and_return(nil)

      get '/api/v1/client_build', headers: headers

      expect(response).to have_http_status(200)
      expect(response.parsed_body['build']).to be_nil
    end

    it 'falls back to SOURCE_COMMIT when there is no manifest' do
      FileUtils.rm_f(manifest)
      allow(Mastodon::Version).to receive(:source_commit).and_return('0123456789abcdef0123')

      get '/api/v1/client_build', headers: headers

      expect(response.parsed_body['build']).to eq('0123456789abcdef')
    end
  end

  describe 'initial state' do
    it 'carries the same marker as the API' do
      sign_in(user)
      get '/home'

      expect(response).to have_http_status(200)

      state = JSON.parse(response.parsed_body.at_css('script#initial-state').text)

      get '/api/v1/client_build', headers: headers

      expect(state.dig('meta', 'client_build')).to be_present
      expect(state.dig('meta', 'client_build')).to eq(response.parsed_body['build'])
    end
  end
end
