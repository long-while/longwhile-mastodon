# frozen_string_literal: true

require 'rails_helper'

RSpec.describe REST::AnnouncementSerializer do
  subject do
    serialized_record_json(
      announcement,
      described_class,
      options: {
        scope: current_user,
        scope_name: :current_user,
      }
    )
  end

  let(:current_user) { Fabricate(:user) }
  let(:announcement) { Fabricate(:announcement, starts_at: 10.days.ago, published_at: 10.days.ago, ends_at: 5.days.from_now) }

  context 'when date fields are populated' do
    it 'parses as RFC 3339 datetime' do
      expect(subject)
        .to include(
          'starts_at' => match_api_datetime_format,
          'ends_at' => match_api_datetime_format,
          'published_at' => match_api_datetime_format,
          'updated_at' => match_api_datetime_format
        )
    end
  end

  context 'when the announcement comes from a status with a content warning' do
    let(:status) { Fabricate(:status, text: '스포일러 본문', spoiler_text: '영화 결말', sensitive: true) }
    let(:announcement) { Fabricate(:announcement, text: '', status: status, published_at: 1.day.ago) }

    it 'includes the spoiler text and the sensitive flag' do
      expect(subject).to include('spoiler_text' => '영화 결말', 'sensitive' => true)
    end
  end

  context 'when the announcement comes from a status without a content warning' do
    let(:status) { Fabricate(:status, text: '그냥 공지') }
    let(:announcement) { Fabricate(:announcement, text: '', status: status, published_at: 1.day.ago) }

    it 'sends an empty spoiler text' do
      expect(subject).to include('spoiler_text' => '', 'sensitive' => false)
    end
  end

  context 'when the announcement is written by an admin' do
    it 'leaves the content warning fields out' do
      expect(subject.keys).to_not include('spoiler_text', 'sensitive')
    end
  end
end
