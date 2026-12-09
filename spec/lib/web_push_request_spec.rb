# frozen_string_literal: true

require 'rails_helper'

RSpec.describe WebPushRequest do
  subject(:request) { described_class.new(Fabricate.build(:web_push_subscription)) }

  describe '#payload_subject' do
    it 'uses the contact email when it is set' do
      Setting.site_contact_email = 'admin@example.com'

      expect(request.send(:payload_subject)).to eq 'mailto:admin@example.com'
    end

    it 'falls back to the site address when the contact email is blank' do
      Setting.site_contact_email = ''

      expect(request.send(:payload_subject)).to eq "https://#{Rails.configuration.x.web_domain}"
    end
  end
end
