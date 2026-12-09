# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Notifications and pending mentions', :inline_jobs, :js, :streaming do
  let(:user) { Fabricate(:user, account: Fabricate(:account, username: 'alice')) }
  let(:bob)  { Fabricate(:user, account: Fabricate(:account, username: 'bob')).account }

  before do
    Web::Setting.where(user: user).first_or_initialize(user: user).update!(data: { introductionVersion: 2018_12_16_044202 })
    user.account.follow!(bob)
    bob.follow!(user.account)

    PostStatusService.new.call(bob, text: '@alice waiting-for-an-answer')
    answered = PostStatusService.new.call(bob, text: '@alice already-answered')
    PostStatusService.new.call(user.account, text: '@bob done', thread: answered)

    sign_in user
  end

  it 'lists both mentions in notifications' do
    visit '/notifications'

    expect(page).to have_css('.status__content', text: 'waiting-for-an-answer')
    expect(page).to have_css('.status__content', text: 'already-answered')
  end

  it 'keeps only the unanswered mention on the pending mentions page' do
    visit '/pending-mentions'

    expect(page).to have_css('.status__content', text: 'waiting-for-an-answer')
    expect(page).to have_no_css('.status__content', text: 'already-answered')
  end

  describe 'Stop waiting' do
    def eventually(timeout: Capybara.default_max_wait_time)
      deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + timeout
      loop do
        value = yield
        return value if value.to_i.positive?
        return value if Process.clock_gettime(Process::CLOCK_MONOTONIC) > deadline

        sleep 0.05
      end
    end

    def stop_waiting
      visit '/pending-mentions'
      expect(page).to have_css('.status__content', text: 'waiting-for-an-answer')
      find('.status__action-bar .pending-dismiss-icon').click
      expect(page).to have_css('.safety-action-modal', text: '이 멘션을 대기열에서 제외하시겠습니까?')
    end

    it 'removes the mention without notifying the author' do
      stop_waiting
      click_on '그냥 제외'

      expect(page).to have_no_css('.status__content', text: 'waiting-for-an-answer')
      expect(page).to have_text('대기열에서 제외했습니다.')
      expect(MentionQueueDismissal.where(account: user.account).count).to eq 1
      expect(Favourite.where(account: user.account)).to be_empty
    end

    it 'removes the mention and favourites it' do
      stop_waiting
      click_on '마음 누르고 제외'

      expect(page).to have_no_css('.status__content', text: 'waiting-for-an-answer')
      expect(page).to have_text('대기열에서 제외했습니다.')
      expect(MentionQueueDismissal.where(account: user.account).count).to eq 1
      expect(eventually { Favourite.where(account: user.account).count }).to eq 1
    end

    it 'keeps a favourited mention and then removes it without asking' do
      visit '/pending-mentions'
      expect(page).to have_css('.status__content', text: 'waiting-for-an-answer')

      find('.status__action-bar .star-icon').click
      expect(page).to have_css('.status__action-bar .star-icon.active')
      expect(page).to have_css('.status__content', text: 'waiting-for-an-answer')

      find('.status__action-bar .pending-dismiss-icon').click

      expect(page).to have_no_css('.safety-action-modal')
      expect(page).to have_text('대기열에서 제외했습니다.')
      expect(page).to have_no_css('.status__content', text: 'waiting-for-an-answer')
      expect(MentionQueueDismissal.where(account: user.account).count).to eq 1
      expect(Favourite.where(account: user.account).count).to eq 1
    end

    it 'remembers the choice when asked not to ask again' do
      stop_waiting
      find('.confirmation-modal__option .check-box').click
      click_on '그냥 제외'

      expect(page).to have_no_css('.status__content', text: 'waiting-for-an-answer')
      expect(saved_dismiss_action).to eq 'plain'
    end

    def saved_dismiss_action
      Timeout.timeout(10) do
        loop do
          value = Web::Setting.find_by(user: user)&.data&.dig('pendingMentions', 'dismissAction')
          return value if value

          sleep 0.25
        end
      end
    end
  end
end
