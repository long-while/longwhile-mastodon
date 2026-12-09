# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'The account show page' do
  it 'has valid opengraph tags' do
    alice = Fabricate(:account, username: 'alice', display_name: 'Alice')
    _status = Fabricate(:status, account: alice, text: 'Hello World')

    get '/@alice'

    expect(head_link_icons.size).to eq(1)

    expect(head_meta_content('og:title')).to match alice.display_name
    expect(head_meta_content('og:type')).to eq 'profile'
    expect(head_meta_content('og:image')).to match '.+'
    expect(head_meta_content('og:url')).to eq short_account_url(username: alice.username)
  end

  it 'links every generated size of an uploaded favicon' do
    favicon = Fabricate(:site_upload, var: 'favicon')
    Fabricate(:account, username: 'alice')

    get '/@alice'

    expect(head_link_icons.map { |link| [link['sizes'], link['href']] })
      .to eq(SiteUpload::FAVICON_SIZES.map { |size| ["#{size}x#{size}", favicon.file.url(size)] })
  end
end
