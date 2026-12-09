# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Followed tags timeline' do
  let(:viewer_user) { Fabricate(:user) }
  let(:viewer)      { viewer_user.account }
  let(:followed)    { Fabricate(:account) }
  let(:stranger)    { Fabricate(:account) }
  let(:token)       { Fabricate(:accessible_access_token, resource_owner_id: viewer_user.id, scopes: 'read:statuses') }
  let(:headers)     { { 'Authorization' => "Bearer #{token.token}" } }
  let(:tags)        { %w(cats dogs birds fish frogs).map { |name| Fabricate(:tag, name: name) } }

  before do
    viewer.follow!(followed)
    tags.each { |tag| TagFollow.create!(account: viewer, tag: tag) }
  end

  def tagged(account, tag, visibility: :private)
    Fabricate(:status, account: account, visibility: visibility, tags: [tag])
  end

  def ids_from(path, params = {})
    get path, headers: headers, params: params
    expect(response).to have_http_status(200)
    response.parsed_body.pluck(:id)
  end

  shared_examples 'the followed-authors filter' do
    it 'hides followers-only and unlisted posts of strangers' do
      own        = tagged(viewer, tags[0])
      friend     = tagged(followed, tags[1])
      private_s  = tagged(stranger, tags[0])
      unlisted_s = tagged(stranger, tags[1], visibility: :unlisted)

      expect(fetch_ids).to include(own.id.to_s, friend.id.to_s)
      expect(fetch_ids).to_not include(private_s.id.to_s, unlisted_s.id.to_s)
    end

    it 'keeps hiding strangers when the viewer has blocked and muted someone' do
      viewer.block!(Fabricate(:account))
      viewer.mute!(Fabricate(:account))
      private_s = tagged(stranger, tags[0])
      friend    = tagged(followed, tags[0])

      expect(fetch_ids).to include(friend.id.to_s)
      expect(fetch_ids).to_not include(private_s.id.to_s)
    end

    it 'never shows direct messages, even from followed authors' do
      dm          = tagged(followed, tags[0], visibility: :direct)
      stranger_dm = tagged(stranger, tags[1], visibility: :direct)

      expect(fetch_ids).to_not include(dm.id.to_s, stranger_dm.id.to_s)
    end
  end

  describe 'GET /api/v1/timelines/followed_tags' do
    def fetch_ids(params = {})
      ids_from('/api/v1/timelines/followed_tags', params)
    end

    it_behaves_like 'the followed-authors filter'

    it 'covers every followed tag, past the four-tag limit of any[]' do
      statuses = tags.map { |tag| tagged(followed, tag) }

      expect(fetch_ids).to match_array(statuses.map { |status| status.id.to_s })
    end

    it 'leaves out tags the viewer does not follow' do
      other = tagged(followed, Fabricate(:tag, name: 'unrelated'))

      expect(fetch_ids).to_not include(other.id.to_s)
    end

    it 'lists each post once even when it carries several followed tags' do
      both = Fabricate(:status, account: followed, visibility: :private, tags: tags.first(2))

      expect(fetch_ids.count(both.id.to_s)).to eq 1
    end

    it 'is empty when the viewer follows no tags' do
      TagFollow.where(account: viewer).delete_all
      tagged(followed, tags[0])

      expect(fetch_ids).to be_empty
    end

    it 'pages with max_id and since_id' do
      older = tagged(followed, tags[0])
      newer = tagged(followed, tags[1])

      expect(fetch_ids(max_id: newer.id)).to eq [older.id.to_s]
      expect(fetch_ids(since_id: older.id)).to eq [newer.id.to_s]
      expect(response.headers['Link'].to_s).to include('/api/v1/timelines/followed_tags')
    end

    it 'requires a signed-in user' do
      get '/api/v1/timelines/followed_tags'

      expect(response).to have_http_status(401)
    end

    it 'requires the read:statuses scope' do
      other_token = Fabricate(:accessible_access_token, resource_owner_id: viewer_user.id, scopes: 'read:accounts')
      get '/api/v1/timelines/followed_tags', headers: { 'Authorization' => "Bearer #{other_token.token}" }

      expect(response).to have_http_status(403)
    end

    it 'refuses an app token without a user' do
      app_token = Fabricate(:accessible_access_token, resource_owner_id: nil, scopes: 'read:statuses')
      get '/api/v1/timelines/followed_tags', headers: { 'Authorization' => "Bearer #{app_token.token}" }

      expect(response).to have_http_status(422)
    end

    it 'shows the announcement account without following it, but never its DMs' do
      announcer = Fabricate(:account)
      announcer.update_columns(username: PublicFeed::ANNOUNCEMENT_USERNAME)
      unlisted  = tagged(announcer, tags[0], visibility: :unlisted)
      private_s = tagged(announcer, tags[1])
      dm        = tagged(announcer, tags[2], visibility: :direct)

      expect(fetch_ids).to include(unlisted.id.to_s, private_s.id.to_s)
      expect(fetch_ids).to_not include(dm.id.to_s)
    end

    it 'leaves out boosts, which carry no tags of their own' do
      original = tagged(followed, tags[0])
      boost    = Fabricate(:status, account: followed, reblog: original, visibility: :private)

      expect(fetch_ids).to include(original.id.to_s)
      expect(fetch_ids).to_not include(boost.id.to_s)
    end

    it 'hides followed authors who are suspended or silenced' do
      suspended = Fabricate(:account).tap { |a| viewer.follow!(a) }
      silenced  = Fabricate(:account).tap { |a| viewer.follow!(a) }
      from_suspended = tagged(suspended, tags[0])
      from_silenced  = tagged(silenced, tags[0])
      suspended.suspend!
      silenced.silence!

      expect(fetch_ids).to_not include(from_suspended.id.to_s, from_silenced.id.to_s)
    end

    it 'narrows to local posts and to posts with media' do
      remote_author = Fabricate(:account, domain: 'remote.example').tap { |a| viewer.follow!(a) }
      local_s  = tagged(followed, tags[0])
      remote_s = tagged(remote_author, tags[0])
      with_media = tagged(followed, tags[1])
      Fabricate(:media_attachment, account: followed, status: with_media)

      expect(fetch_ids(local: true)).to include(local_s.id.to_s)
      expect(fetch_ids(local: true)).to_not include(remote_s.id.to_s)
      expect(fetch_ids(only_media: true)).to eq [with_media.id.to_s]
    end

    it 'ignores the admin switches for the public topic feeds' do
      Setting.local_topic_feed_access  = 'disabled'
      Setting.remote_topic_feed_access = 'disabled'
      remote_author = Fabricate(:account, domain: 'remote.example').tap { |a| viewer.follow!(a) }
      local_s  = tagged(followed, tags[0])
      remote_s = tagged(remote_author, tags[0])

      expect(fetch_ids).to include(local_s.id.to_s, remote_s.id.to_s)
    end

    context 'when the viewer may read DMs as staff' do
      let(:viewer_user) { Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:view_direct_messages])) }

      it_behaves_like 'the followed-authors filter'

      it 'hides posts that mention the staff member, as the public tab does' do
        mentioning = tagged(followed, tags[0])
        Fabricate(:mention, account: viewer, status: mentioning)
        plain = tagged(followed, tags[1])

        expect(fetch_ids).to include(plain.id.to_s)
        expect(fetch_ids).to_not include(mentioning.id.to_s)
      end
    end
  end

  describe 'GET /api/v1/timelines/tag/:name with any[]' do
    def fetch_ids(params = {})
      ids_from("/api/v1/timelines/tag/#{tags[0].name}", { any: [tags[1].name, tags[2].name] }.merge(params))
    end

    it_behaves_like 'the followed-authors filter'
  end
end
