# frozen_string_literal: true

require 'rails_helper'

RSpec.describe ApiErrors do
  describe '.message' do
    it 'answers in Korean regardless of the current locale' do
      I18n.with_locale(:en) do
        expect(described_class.message(:not_found)).to eq(I18n.t('api_errors.not_found', locale: :ko))
      end
    end

    it 'does not leak parameter names or status codes' do
      expect(described_class.message(:bad_request)).to_not match(/\d{3}|param/i)
    end
  end

  describe '.for_status' do
    it 'maps well-known statuses to their own sentence' do
      expect(described_class.for_status(404)).to eq(described_class.message(:not_found))
      expect(described_class.for_status(403)).to eq(described_class.message(:forbidden))
      expect(described_class.for_status(429)).to eq(described_class.message(:too_many_requests))
    end

    it 'falls back to the temporary-problem sentence for server errors' do
      expect(described_class.for_status(500)).to eq(described_class.message(:unavailable))
      expect(described_class.for_status(503)).to eq(described_class.message(:unavailable))
    end
  end

  it 'has an English counterpart for every Korean key' do
    ko = I18n.t('api_errors', locale: :ko).keys
    en = I18n.t('api_errors', locale: :en).keys

    expect(en).to match_array(ko)
  end
end
