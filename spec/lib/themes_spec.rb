# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Themes do
  describe '#path_for' do
    it 'returns the stylesheet source of every configured theme' do
      described_class.instance.names.each do |name|
        expect(described_class.instance.path_for(name)).to match(%r{\Astyles/.+\.scss\z})
      end
    end

    it 'raises for a theme that is not configured' do
      expect { described_class.instance.path_for('no-such-theme') }.to raise_error(KeyError)
    end
  end

  describe '.color_for' do
    it 'is light for every -light theme and dark otherwise' do
      expect(described_class.color_for('mastodon-bird-ui-light')).to eq described_class::THEME_COLORS[:light]
      expect(described_class.color_for('mastodon-bird-ui-dark')).to eq described_class::THEME_COLORS[:dark]
    end

    it 'matches the background in each variant palette' do
      described_class::BACKGROUND_COLORS.each do |name, color|
        scss = Rails.root.join('app', 'javascript', described_class.instance.path_for(name)).read
        variable = name.end_with?('-light') ? 'lw-l-bg' : 'lw-d-bg'

        expect(scss[/^\$#{variable}: (#\h+);/, 1]).to eq(color), "#{name}: $#{variable}"
      end
    end
  end
end
