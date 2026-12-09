# frozen_string_literal: true

require 'rails_helper'

RSpec.describe SettingsSearchIndex do
  it 'only points at Korean strings that exist' do
    described_class::ENTRIES.each do |key, entry|
      entry[:keys].each do |i18n_key|
        expect(I18n.exists?(i18n_key, :ko)).to be(true), "#{key}: #{i18n_key} has no Korean string"
      end
    end
  end

  it 'only names items the settings menu has' do
    menu_keys = Rails.root.join('config', 'navigation.rb').read.scan(/\.item :([a-z_]+)/).flatten.map(&:to_sym)

    expect(described_class::ENTRIES.keys - menu_keys).to be_empty
  end

  it 'returns the screen labels and the extra words separately' do
    I18n.with_locale(:ko) do
      expect(described_class.labels_for(:profile)).to include('팔로우를 직접 승인하기')
      expect(described_class.words_for(:profile)).to include('프로텍트')
      expect(described_class.labels_for(:unknown)).to eq []
      expect(described_class.words_for(nil)).to eq []
    end
  end
end
