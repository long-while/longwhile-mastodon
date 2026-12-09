# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Status text search' do
  let(:user)    { Fabricate(:user) }
  let(:viewer)  { user.account }
  let(:alice)   { Fabricate(:account, username: 'alice') }
  let(:bob)     { Fabricate(:account, username: 'bob') }
  let(:carol)   { Fabricate(:account, username: 'carol') }
  let(:scopes)  { 'read:statuses' }
  let(:token)   { Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: scopes) }
  let(:headers) { { 'Authorization' => "Bearer #{token.token}" } }

  before { viewer.follow!(alice) }

  def post_by(account, text, visibility: :private, mentions: [], **)
    Fabricate(:status, account: account, text: text, visibility: visibility, **).tap do |status|
      mentions.each { |mentioned| Fabricate(:mention, status: status, account: mentioned) }
    end
  end

  def search(as: headers, **params)
    get '/api/v1/statuses/search', headers: as, params: params
    response
  end

  def found_ids(**)
    result = search(**)
    expect(result).to have_http_status(200)
    result.parsed_body.pluck(:id)
  end

  def ids(*statuses)
    statuses.map { |status| status.id.to_s }
  end

  def headers_for(user)
    { 'Authorization' => "Bearer #{Fabricate(:accessible_access_token, resource_owner_id: user.id, scopes: scopes).token}" }
  end

  describe 'parameters' do
    it 'requires a signed-in user with read:statuses' do
      get '/api/v1/statuses/search', params: { q: '안녕' }

      expect(response).to have_http_status(401)
    end

    it 'refuses an app token that has no user behind it' do
      app_token = Fabricate(:accessible_access_token, resource_owner_id: nil, scopes: scopes)
      Fabricate(:status, account: alice, text: '앱 토큰 검사', visibility: :public)

      expect(search(q: '앱 토큰', as: { 'Authorization' => "Bearer #{app_token.token}" })).to have_http_status(422)
    end

    it 'refuses a one-character query in Korean' do
      expect(search(q: '안')).to have_http_status(422)
      expect(response.parsed_body[:error]).to eq '검색어를 2자 이상 입력해 주세요.'
    end

    it 'refuses an empty query when searching every post' do
      expect(search(q: '   ')).to have_http_status(422)
    end

    it 'refuses an unknown filter or source' do
      expect(search(q: '안녕', filter: 'everything')).to have_http_status(422)
      expect(search(q: '안녕', source: 'trends')).to have_http_status(422)
      expect(search(q: '안녕', filter: ['all'])).to have_http_status(422)
    end

    it 'refuses an overly long query' do
      expect(search(q: '가' * 101)).to have_http_status(422)
    end

    it 'accepts a max_id beyond bigint as the largest possible id' do
      hit = post_by(alice, '커서 범위 검사')

      expect(found_ids(q: '커서 범위', max_id: '9' * 40)).to eq ids(hit)
      expect(found_ids(q: '커서 범위', max_id: '9223372036854775808')).to eq ids(hit)
    end

    it 'answers 503 with a Korean message when the database gives up' do
      allow(StatusTextSearch).to receive(:new).and_wrap_original do |original, *args, **kwargs|
        original.call(*args, **kwargs).tap { |search| allow(search).to receive(:get).and_raise(StatusTextSearch::QueryTimeout) }
      end

      expect(search(q: '안녕')).to have_http_status(503)
      expect(response.parsed_body[:error]).to include '오래 걸렸습니다'
    end
  end

  describe 'matching' do
    it 'finds a partial match in the body, case-insensitively' do
      hit = post_by(alice, '오늘 날씨가 Sunny 하네요')
      post_by(alice, '내일은 비')

      expect(found_ids(q: '날씨')).to eq ids(hit)
      expect(found_ids(q: 'sUNNY')).to eq ids(hit)
    end

    it 'finds a match in the content warning' do
      hit = post_by(alice, '본문', spoiler_text: '스포일러 주의')

      expect(found_ids(q: '스포일러')).to eq ids(hit)
    end

    it 'treats LIKE wildcards and backslashes as plain characters' do
      percent = post_by(alice, '100% 확실')
      post_by(alice, '1000 확실')
      underscore = post_by(alice, 'snake_case 이름')
      post_by(alice, 'snakeXcase 이름')
      backslash = post_by(alice, 'C:\\temp 경로')
      post_by(alice, 'C:temp 경로')

      expect(found_ids(q: '0%')).to eq ids(percent)
      expect(found_ids(q: 'e_c')).to eq ids(underscore)
      expect(found_ids(q: ':\\t')).to eq ids(backslash)
    end

    it 'ignores matches that only hit decoration markup' do
      colored = post_by(alice, '[color:f00]빨강[/color] 글씨')
      bold    = post_by(alice, '**굵게** 쓴 글')

      expect(found_ids(q: 'color')).to eq []
      expect(found_ids(q: 'f00')).to eq []
      expect(found_ids(q: '**')).to eq []
      expect(found_ids(q: '빨강')).to eq ids(colored)
      expect(found_ids(q: '굵게')).to eq ids(bold)
    end

    it 'leaves out boosts and deleted posts' do
      original = post_by(alice, '부스트할 글')
      Fabricate(:status, account: carol, reblog: original)
      deleted = post_by(alice, '부스트할 글 지움')
      deleted.discard

      expect(found_ids(q: '부스트할')).to eq ids(original)
    end

    it 'does not surface a followers-only original through a boost by someone the viewer follows' do
      original = post_by(bob, '부스트된 비공개 원본')
      Fabricate(:status, account: alice, reblog: original)

      expect(found_ids(q: '부스트된')).to eq []

      viewer.follow!(bob)
      expect(found_ids(q: '부스트된')).to eq ids(original)
    end
  end

  describe 'who can see what' do
    it 'does not leak followers-only posts of people the viewer does not follow' do
      followed = post_by(alice, '비밀 이야기')
      post_by(bob, '비밀 이야기 bob')
      post_by(bob, '비밀 이야기 미등재', visibility: :unlisted)
      mentioned = post_by(bob, '비밀 이야기 멘션', mentions: [viewer])
      everyone  = post_by(bob, '비밀 이야기 공개', visibility: :public)
      own       = post_by(viewer, '비밀 이야기 내 글')

      expect(found_ids(q: '비밀')).to match_array ids(followed, mentioned, everyone, own)
    end

    it 'shows direct messages only to their author and the people they mention' do
      post_by(alice, '몰래 보내는 DM', visibility: :direct, mentions: [carol])
      to_me   = post_by(bob, '몰래 보내는 DM 나에게', visibility: :direct, mentions: [viewer])
      from_me = post_by(viewer, '몰래 보내는 DM 내가', visibility: :direct, mentions: [carol])

      expect(found_ids(q: '몰래')).to match_array ids(to_me, from_me)
    end

    it 'does not give staff who may read every DM anything more than a regular user' do
      admin_user = Fabricate(:admin_user)
      dm         = post_by(alice, '운영진 검색 DM', visibility: :direct, mentions: [carol])
      private    = post_by(bob, '운영진 검색 비공개')

      get "/api/v1/statuses/#{dm.id}", headers: headers_for(admin_user)
      expect(response).to have_http_status(200)
      get "/api/v1/statuses/#{private.id}", headers: headers_for(admin_user)
      expect(response).to have_http_status(200)

      expect(found_ids(q: '운영진', as: headers_for(admin_user))).to eq []
    end

    it 'shows announcement-account posts and pinned announcements to everyone, like StatusPolicy' do
      announcer = Fabricate.build(:account, username: PublicFeed::ANNOUNCEMENT_USERNAME).tap { |account| account.save!(validate: false) }
      notice    = post_by(announcer, '공지 사항 계정 글')
      pinned    = post_by(bob, '공지 사항 판에 올린 글')
      announcement = Fabricate(:announcement, status: pinned, text: pinned.text, published: true)

      expect(found_ids(q: '공지 사항')).to match_array ids(notice, pinned)

      announcement.update!(published: false)
      expect(found_ids(q: '공지 사항')).to eq ids(notice)
    end

    it 'shows a pinned unlisted announcement post to everyone, like StatusPolicy' do
      pinned = post_by(bob, '미등재 공지 판 글', visibility: :unlisted)
      post_by(bob, '미등재 공지 판 아닌 글', visibility: :unlisted)
      announcement = Fabricate(:announcement, status: pinned, text: pinned.text, published: true)

      expect(found_ids(q: '미등재 공지 판')).to eq ids(pinned)

      announcement.update!(published: false)
      expect(found_ids(q: '미등재 공지 판')).to eq []
    end

    it 'leaves out direct messages the viewer hid for themselves' do
      kept   = post_by(alice, '숨김 검사 남김', visibility: :direct, mentions: [viewer])
      hidden = post_by(alice, '숨김 검사 지움', visibility: :direct, mentions: [viewer])
      mine   = post_by(viewer, '숨김 검사 내 글', visibility: :direct, mentions: [alice])
      DmHiddenStatus.create!(account: viewer, status: hidden)
      DmHiddenStatus.create!(account: viewer, status: mine)
      DmHiddenStatus.create!(account: alice, status: kept)

      expect(found_ids(q: '숨김 검사')).to eq ids(kept)
    end

    it 'leaves out the notices the server writes into a conversation' do
      post_by(alice, '안내문 검사 제목', visibility: :direct, mentions: [viewer], spoiler_text: "#{DmRoom::TITLE_EVENT_PREFIX}abc")
      post_by(alice, '안내문 검사 멤버', visibility: :direct, mentions: [viewer], spoiler_text: "#{DmRoom::MEMBER_EVENT_PREFIX}abc")
      normal = post_by(alice, '안내문 검사 일반', visibility: :direct, mentions: [viewer], spoiler_text: '경고')

      expect(found_ids(q: '안내문 검사')).to eq ids(normal)
    end

    it 'leaves out suspended, deleted and anonymized authors' do
      suspended  = Fabricate(:account, suspended_at: Time.now.utc)
      anonymized = Fabricate(:account, anonymized_at: Time.now.utc)
      [suspended, anonymized].each { |author| viewer.follow!(author) }
      post_by(suspended, '사라진 작성자')
      post_by(anonymized, '사라진 작성자 익명')
      kept = post_by(alice, '사라진 작성자 아님')

      expect(found_ids(q: '사라진')).to eq ids(kept)
    end

    context 'with the followed-authors rule' do
      let!(:stranger_post) { post_by(bob, '차단 뮤트 검사 비공개') }
      let!(:followed_post) { post_by(alice, '차단 뮤트 검사 팔로우') }

      it 'holds when the viewer has no blocks or mutes' do
        expect(found_ids(q: '차단 뮤트')).to eq ids(followed_post)
      end

      it 'holds when the viewer blocks and mutes others' do
        viewer.block!(carol)
        viewer.mute!(Fabricate(:account))

        expect(found_ids(q: '차단 뮤트')).to eq ids(followed_post)
        expect(found_ids(q: '차단 뮤트')).to_not include(stranger_post.id.to_s)
      end
    end

    it 'leaves out people the viewer muted or blocked, and people who blocked the viewer' do
      muted   = Fabricate(:account)
      blocked = Fabricate(:account)
      blocker = Fabricate(:account)
      [muted, blocked, blocker].each { |author| viewer.follow!(author) }
      post_by(muted, '관계 검사 뮤트')
      post_by(blocked, '관계 검사 차단')
      post_by(blocker, '관계 검사 차단당함', visibility: :public)
      viewer.mute!(muted)
      viewer.block!(blocked)
      blocker.block!(viewer)
      kept = post_by(alice, '관계 검사 남음')

      expect(found_ids(q: '관계 검사')).to eq ids(kept)
    end

    it 'leaves out accounts on a domain the viewer blocked' do
      remote = Fabricate(:account, domain: 'blocked.example', username: 'far')
      post_by(remote, '도메인 검사 원격', visibility: :public)
      kept = post_by(alice, '도메인 검사 로컬')
      viewer.block_domain!('blocked.example')

      expect(found_ids(q: '도메인 검사')).to eq ids(kept)
    end
  end

  describe 'filters and sources' do
    let!(:timeline) { post_by(alice, '조합 검사 타임라인') }
    let!(:mention)  { post_by(bob, '조합 검사 멘션', mentions: [viewer]) }
    let!(:dm)       { post_by(bob, '조합 검사 DM', visibility: :direct, mentions: [viewer]) }
    let!(:mine)     { post_by(viewer, '조합 검사 내 글') }
    let!(:hidden)   { post_by(carol, '조합 검사 남의 글') }

    before do
      [timeline, dm, hidden].each { |status| Fabricate(:bookmark, account: viewer, status: status) }
      [mention, mine, hidden].each { |status| Fabricate(:favourite, account: viewer, status: status) }
    end

    expected = {
      %w(all all) => %i(timeline mention dm mine),
      %w(mentions all) => %i(mention),
      %w(direct all) => %i(dm),
      %w(mine all) => %i(mine),
      %w(all bookmarks) => %i(timeline dm),
      %w(mentions bookmarks) => %i(),
      %w(direct bookmarks) => %i(dm),
      %w(mine bookmarks) => %i(),
      %w(all favourites) => %i(mention mine),
      %w(mentions favourites) => %i(mention),
      %w(direct favourites) => %i(),
      %w(mine favourites) => %i(mine),
    }

    expected.each do |(filter, source), names|
      it "gives #{names.inspect} for filter=#{filter} source=#{source}" do
        expected_ids = names.map { |name| public_send(name).id.to_s }

        expect(found_ids(q: '조합 검사', filter: filter, source: source)).to match_array expected_ids
      end
    end

    it 'lists every bookmark, newest first, when the query is empty' do
      expect(found_ids(source: 'bookmarks')).to eq ids(dm, timeline)
      expect(found_ids(q: '', source: 'favourites')).to eq ids(mine, mention)
    end

    it 'drops a bookmarked post once the viewer can no longer see it' do
      viewer.unfollow!(alice)

      expect(found_ids(source: 'bookmarks')).to eq ids(dm)
    end
  end

  describe 'pagination' do
    it 'pages with max_id through the Link header without gaps or overlaps' do
      statuses = Array.new(5) { |i| post_by(alice, "페이지 검사 #{i}") }

      first_page = found_ids(q: '페이지', limit: 2)
      next_link  = LinkHeader.parse(response.headers['Link']).find_link(%w(rel next))
      expect(next_link.href).to include('max_id=', 'q=', 'source=all', 'filter=all')

      second_page = found_ids(q: '페이지', limit: 2, max_id: first_page.last)
      third_page  = found_ids(q: '페이지', limit: 2, max_id: second_page.last)

      expect(first_page + second_page + third_page).to eq ids(*statuses.reverse)
      expect(response.headers['Link']).to be_nil
    end

    it 'fills a page even when invisible candidates sit in between' do
      visible = Array.new(3) do |i|
        post_by(bob, "끼어든 글 비공개 #{i}")
        post_by(alice, "끼어든 글 보임 #{i}")
      end

      expect(found_ids(q: '끼어든', limit: 3)).to eq ids(*visible.reverse)
    end

    it 'caps the page size at 40' do
      Array.new(41) { |i| post_by(alice, "최대 검사 #{i}") }

      expect(found_ids(q: '최대 검사', limit: 100).size).to eq 40
    end
  end
end
