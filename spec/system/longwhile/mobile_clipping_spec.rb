# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Mobile clipping and dragging', :js, :streaming do
  let(:user) { Fabricate(:user, account: Fabricate(:account, username: 'alice')) }
  let(:original_window_size) { page.current_window.size }

  before do
    Web::Setting.where(user: user).first_or_initialize(user: user).update!(data: { introductionVersion: 2018_12_16_044202 })
    sign_in user
    original_window_size
    page.current_window.resize_to(375, 812)
  end

  after { page.current_window.resize_to(*original_window_size) }

  describe 'a collapsed long post' do
    before do
      paragraphs = Array.new(12) { |i| "#{i + 1}번째 문단입니다. 줄이 여러 번 넘어가도록 한국어 문장을 길게 이어서 적어 둡니다. 받침과 꼬리가 잘리는지 봅니다." }
      PostStatusService.new.call(user.account, text: paragraphs.join("\n\n"), visibility: :public)
    end

    it 'fades out its last lines instead of cutting a line in half above "read more"' do
      visit '/@alice'

      expect(page).to have_css('.status__content--collapsed')
      expect(page).to have_css('.status__content__read-more-button')

      mask = page.evaluate_script(<<~JS)
        (() => {
          const style = getComputedStyle(document.querySelector('.status__content--collapsed'));
          return style.maskImage || style.webkitMaskImage;
        })()
      JS
      expect(mask).to include('linear-gradient')
    end
  end

  describe 'the page height' do
    before { allow(Mastodon::DmChat).to receive(:enabled?).and_return(true) }

    it 'lets go of the 100vh minimum on the DM screen only' do
      visit '/messages'
      expect(page).to have_css('body.layout-messages')

      expect(min_heights).to eq('body' => '0px', 'holder' => '0px', 'holderChild' => '0px')

      visit '/home'
      expect(page).to have_css('body.layout-single-column:not(.layout-messages) .columns-area')

      viewport_height = page.evaluate_script('window.innerHeight')
      expect(min_heights['body']).to eq "#{viewport_height}px"
    end
  end

  describe 'text inputs on touch screens' do
    let(:inputs) do
      [
        '.dm-recipient__search input',
        '.dm-room-header__title-input',
        '.dm-room-list__search input',
        '.bookmark-search__input',
        '.bookmark-note-modal__field',
        'body .lw-modal__input',
      ]
    end

    it 'never drops below 16px' do
      visit '/home'
      expect(page).to have_css('.ui')

      sizes = inputs.index_with { |selector| css_rule_value(selector, 'font-size', media: 'pointer: coarse') }
      expect(sizes.values).to all(eq('16px')), sizes.inspect
    end
  end

  describe 'smaller clipping and scrolling fixes' do
    before { visit '/home' }

    it 'ends long names in the drawer profile card with an ellipsis instead of cutting them off' do
      find('.column-header__avatar-menu').click
      expect(page).to have_css('.navigation-panel__wrapper--open .navigation-panel__profile-meta')

      styles = page.evaluate_script(<<~JS)
        (() => {
          const meta = getComputedStyle(document.querySelector('.navigation-panel__wrapper--open .navigation-panel__profile-meta'));
          const name = getComputedStyle(document.querySelector('.navigation-panel__wrapper--open .navigation-panel__profile-name'));
          return { minWidth: meta.minWidth, textOverflow: name.textOverflow, whiteSpace: name.whiteSpace };
        })()
      JS
      expect(styles).to eq('minWidth' => '0px', 'textOverflow' => 'ellipsis', 'whiteSpace' => 'nowrap')
    end

    it 'draws a thin line along the top of the bottom bar in the theme border color' do
      expect(page).to have_css('.ui__navigation-bar')

      border = page.evaluate_script(<<~JS)
        (() => {
          const bar = getComputedStyle(document.querySelector('.ui__navigation-bar'));
          const probe = document.createElement('div');
          probe.style.color = 'var(--color-border)';
          document.body.appendChild(probe);
          const expected = getComputedStyle(probe).color;
          probe.remove();
          return { width: bar.borderTopWidth, style: bar.borderTopStyle, matches: bar.borderTopColor === expected };
        })()
      JS
      expect(border).to eq('width' => '1px', 'style' => 'solid', 'matches' => true)
    end

    it 'lets long hashtags wrap inside the post' do
      expect(css_rule_value('.hashtag-bar a', 'overflow-wrap')).to eq 'anywhere'
      expect(css_rule_value('.hashtag-bar a', 'max-width')).to eq '100%'
    end

    it 'keeps scrolling inside a task modal from dragging the page behind it' do
      expect(css_rule_value('body .lw-modal__body', 'overscroll-behavior')).to start_with 'contain'
    end

    it 'stops the drawer from sliding when motion is reduced' do
      expect(css_rule_value('.reduce-motion .navigation-panel__wrapper', 'transition')).to start_with 'none'
      expect(css_rule_value('.navigation-panel__wrapper--open', 'transition', media: 'prefers-reduced-motion')).to start_with 'none'
    end
  end

  def css_rule_value(selector, property, media: nil)
    page.evaluate_script(<<~JS)
      (() => {
        const selector = #{selector.to_json};
        const property = #{property.to_json};
        const media = #{media.to_json};
        let found = null;
        const walk = (rules, inMedia) => {
          for (const rule of rules) {
            if (rule.cssRules) walk(rule.cssRules, inMedia || (rule.media && media && rule.media.mediaText.includes(media)));
            if (!rule.selectorText || (media && !inMedia)) continue;
            const selectors = rule.selectorText.split(',').map((part) => part.trim());
            const value = rule.style.getPropertyValue(property);
            if (selectors.includes(selector) && value) found = value;
          }
        };
        for (const sheet of document.styleSheets) {
          try { walk(sheet.cssRules, false); } catch (e) { /* cross-origin sheet */ }
        }
        return found;
      })()
    JS
  end

  def min_heights
    page.evaluate_script(<<~JS)
      (() => {
        const holder = document.querySelector('.app-holder');
        return {
          body: getComputedStyle(document.body).minHeight,
          holder: getComputedStyle(holder).minHeight,
          holderChild: getComputedStyle(holder.firstElementChild).minHeight,
        };
      })()
    JS
  end
end
