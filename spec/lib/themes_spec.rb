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
      expect(described_class.color_for('mastodon-light')).to eq described_class::THEME_COLORS[:light]
      expect(described_class.color_for('default')).to eq described_class::THEME_COLORS[:dark]
    end

    it 'uses the palette background of the bird-ui themes' do
      expect(described_class.color_for('mastodon-bird-ui-light')).to eq '#ffffff'
      expect(described_class.color_for('mastodon-bird-ui-dark')).to eq '#10171e'
    end

    it 'matches the background in the bird-ui palette' do
      palette = Rails.root.join('app', 'javascript', 'styles', 'mastodon-bird-ui', '_palette.scss').read

      described_class::BACKGROUND_COLORS.each do |name, color|
        variable = name.end_with?('-light') ? 'lw-l-bg' : 'lw-d-bg'
        declared = palette[/^\$#{variable}: (#\h+)(?: !default)?;/, 1]

        expect(declared).to be_present, "#{name}: $#{variable} not found in the palette"
        expect(expand_hex(declared)).to eq(color), "#{name}: $#{variable}"
      end
    end

    it 'only lists themes that are configured' do
      expect(described_class.instance.names).to include(*described_class::BACKGROUND_COLORS.keys)
    end
  end

  def expand_hex(value)
    return value unless value.length == 4

    "##{value[1..].chars.map { |c| c * 2 }.join}"
  end
end
