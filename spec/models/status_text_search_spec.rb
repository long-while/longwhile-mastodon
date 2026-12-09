# frozen_string_literal: true

require 'rails_helper'

RSpec.describe StatusTextSearch do
  let(:viewer) { Fabricate(:account) }
  let(:alice)  { Fabricate(:account) }
  let(:bob)    { Fabricate(:account) }

  before { viewer.follow!(alice) }

  def search(query, account: viewer, **)
    described_class.new(account, query: query, **)
  end

  def candidate_ids(query, account: viewer, **)
    search(query, account: account, **).send(:candidates, 100, nil).map(&:id)
  end

  describe 'the SQL candidates' do
    shared_examples 'keeps the followed-authors rule' do
      it 'drops followers-only posts of people the viewer does not follow' do
        followed = Fabricate(:status, account: alice, text: '후보 검사 팔로우', visibility: :private)
        stranger = Fabricate(:status, account: bob, text: '후보 검사 비팔로우', visibility: :private)
        unlisted = Fabricate(:status, account: bob, text: '후보 검사 미등재', visibility: :unlisted)

        ids = candidate_ids('후보 검사')

        expect(ids).to include(followed.id)
        expect(ids).to_not include(stranger.id, unlisted.id)
      end
    end

    context 'without blocks or mutes' do
      it_behaves_like 'keeps the followed-authors rule'
    end

    context 'with blocks and mutes' do
      before do
        viewer.block!(Fabricate(:account))
        viewer.mute!(Fabricate(:account))
        Fabricate(:account).block!(viewer)
      end

      it_behaves_like 'keeps the followed-authors rule'
    end

    it 'drops direct messages the viewer is not part of, even for staff' do
      admin = Fabricate(:admin_user).account
      dm    = Fabricate(:status, account: alice, text: '후보 DM', visibility: :direct)

      expect(candidate_ids('후보 DM', account: admin)).to_not include(dm.id)
    end

    it 'drops muted, blocked and blocking authors but keeps the viewer' do
      muted   = Fabricate(:account).tap { |account| viewer.follow!(account) }
      blocker = Fabricate(:account)
      Fabricate(:status, account: muted, text: '후보 관계', visibility: :private)
      Fabricate(:status, account: blocker, text: '후보 관계', visibility: :public)
      own = Fabricate(:status, account: viewer, text: '후보 관계', visibility: :private)
      viewer.mute!(muted)
      blocker.block!(viewer)

      expect(candidate_ids('후보 관계')).to eq [own.id]
    end

    it 'drops hidden direct messages and server notices in SQL' do
      hidden = Fabricate(:status, account: alice, text: '후보 숨김', visibility: :direct)
      Fabricate(:mention, status: hidden, account: viewer)
      DmHiddenStatus.create!(account: viewer, status: hidden)
      notice = Fabricate(:status, account: alice, text: '후보 숨김', visibility: :direct, spoiler_text: "#{DmRoom::TITLE_EVENT_PREFIX}x")
      Fabricate(:mention, status: notice, account: viewer)
      shown = Fabricate(:status, account: alice, text: '후보 숨김', visibility: :direct, spoiler_text: 'conversation:title-changed:x')
      Fabricate(:mention, status: shown, account: viewer)

      expect(candidate_ids('후보 숨김')).to eq [shown.id]
    end

    it 'binds the query instead of interpolating it' do
      hostile = "'); DROP TABLE statuses; --"
      status  = Fabricate(:status, account: alice, text: "인젝션 #{hostile}", visibility: :private)

      expect(candidate_ids(hostile)).to eq [status.id]
    end
  end

  describe 'the confirmation step' do
    it 'applies StatusPolicy without the staff bypass to whatever SQL lets through' do
      admin   = Fabricate(:admin_user).account
      dm      = Fabricate(:status, account: alice, text: '확정 검사', visibility: :direct)
      private = Fabricate(:status, account: bob, text: '확정 검사', visibility: :private)

      expect(search('확정 검사', account: admin).send(:confirmed, [dm, private])).to eq []
    end

    it 'drops hidden messages and server notices even when SQL let them through' do
      hidden = Fabricate(:status, account: alice, text: '확정 숨김', visibility: :direct)
      Fabricate(:mention, status: hidden, account: viewer)
      DmHiddenStatus.create!(account: viewer, status: hidden)
      notice = Fabricate(:status, account: alice, text: '확정 숨김', visibility: :direct, spoiler_text: "#{DmRoom::MEMBER_EVENT_PREFIX}x")
      Fabricate(:mention, status: notice, account: viewer)

      expect(search('확정 숨김').send(:confirmed, [hidden, notice])).to eq []
    end

    it 'drops matches that only hit decoration markup' do
      status = Fabricate(:status, account: alice, text: '[bg:0f0]배경[/bg] [u]밑줄[/u] ~~~취소~~~', visibility: :private)

      expect(search('bg:').send(:confirmed, [status])).to eq []
      expect(search('[u]').send(:confirmed, [status])).to eq []
      expect(search('배경 밑줄').send(:confirmed, [status])).to eq [status]
    end
  end

  describe '#get' do
    it 'stops after MAX_BATCHES and hands back a cursor for the rest' do
      stub_const('StatusTextSearch::MAX_BATCHES', 1)
      markup  = Array.new(4) { |i| Fabricate(:status, account: alice, text: "[color:f00]꾸밈 #{i}[/color]", visibility: :private) }
      visible = Fabricate(:status, account: alice, text: 'color 라는 낱말', visibility: :private)

      result = search('color').get(2)
      expect(result.statuses).to eq [visible]
      expect(result.next_max_id).to eq markup[1].id

      next_page = search('color').get(2, result.next_max_id)
      expect(next_page.statuses).to eq []
      expect(next_page.next_max_id).to be_nil
    end

    context 'with the overall deadline' do
      let!(:older)   { Array.new(2) { |i| Fabricate(:status, account: alice, text: "color 옛 글 #{i}", visibility: :private) } }
      let!(:markup)  { Array.new(4) { |i| Fabricate(:status, account: alice, text: "[color:f00]꾸밈 #{i}[/color]", visibility: :private) } }
      let!(:newest)  { Fabricate(:status, account: alice, text: 'color 새 글', visibility: :private) }

      def clocked_search(*readings)
        search('color').tap { |instance| allow(instance).to receive(:monotonic_ms).and_return(*readings) }
      end

      it 'starts no further batch once the time is up, and the next page continues without a gap' do
        result = clocked_search(0, 0, 5_000).get(2)

        expect(result.statuses).to eq [newest]
        expect(result.next_max_id).to eq markup[1].id

        next_page = search('color').get(2, result.next_max_id)
        expect(next_page.statuses).to eq older.reverse
      end

      it 'gives each later batch only the time that is left' do
        allow(Status.connection).to receive(:execute).and_call_original

        clocked_search(0, 0, 3_000).get(2)

        expect(Status.connection).to have_received(:execute).with('SET LOCAL statement_timeout = 5000').once
        expect(Status.connection).to have_received(:execute).with('SET LOCAL statement_timeout = 2000').once
      end

      it 'ends the page with what it has when a later batch is cancelled' do
        calls = 0
        allow(Status.connection).to receive(:execute).and_call_original
        allow(Status.connection).to receive(:execute).with(/statement_timeout/).and_wrap_original do |original, sql|
          calls += 1
          raise ActiveRecord::QueryCanceled if calls > 1

          original.call(sql)
        end

        result = search('color').get(2)

        expect(result.statuses).to eq [newest]
        expect(result.next_max_id).to eq markup[1].id
      end
    end

    it 'turns a statement timeout into QueryTimeout' do
      allow(Status.connection).to receive(:execute).and_call_original
      allow(Status.connection).to receive(:execute).with(/statement_timeout/).and_raise(ActiveRecord::QueryCanceled)

      expect { search('시간 초과').get(20) }.to raise_error(described_class::QueryTimeout)
    end
  end
end
