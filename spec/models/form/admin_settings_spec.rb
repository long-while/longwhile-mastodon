# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Form::AdminSettings do
  describe 'Validations' do
    describe 'site_contact_username' do
      context 'with no accounts' do
        it { is_expected.to_not allow_value('Test').for(:site_contact_username) }
      end

      context 'with an account' do
        before { Fabricate(:account, username: 'Glorp') }

        it { is_expected.to_not allow_value('Test').for(:site_contact_username) }
        it { is_expected.to allow_value('Glorp').for(:site_contact_username) }
      end
    end

    describe 'site_contact_email' do
      before { Fabricate(:account, username: 'Glorp') }

      it 'saves without an email' do
        form = described_class.new(site_contact_username: 'Glorp', site_contact_email: '')

        expect(form).to be_valid
      end

      it 'still requires the username' do
        form = described_class.new(site_contact_username: '', site_contact_email: 'admin@example.com')

        expect(form).to_not be_valid
        expect(form.errors).to include(:site_contact_username)
      end
    end

    describe 'status_length_limit' do
      it { is_expected.to allow_values('500', '1000', '10000').for(:status_length_limit) }
      it { is_expected.to_not allow_values('499', '10001', '', 'abc', '1000.5').for(:status_length_limit) }
    end

    describe 'site_short_title' do
      it { is_expected.to allow_values('', '한참', '열두글자까지되는앱이름임').for(:site_short_title) }
      it { is_expected.to_not allow_value('열세글자부터는안되는앱이름임').for(:site_short_title) }
    end
  end

  describe '#save' do
    describe 'updating digest values' do
      context 'when updating custom css to real value' do
        subject { described_class.new(custom_css: css) }

        let(:css) { 'body { color: red; }' }
        let(:digested) { Digest::SHA256.hexdigest(css) }

        it 'changes relevant digest value' do
          expect { subject.save }
            .to(change { Rails.cache.read(:setting_digest_custom_css) }.to(digested))
        end
      end

      context 'when updating custom css to empty value' do
        subject { described_class.new(custom_css: '') }

        before { Rails.cache.write(:setting_digest_custom_css, 'previous-value') }

        it 'changes relevant digest value' do
          expect { subject.save }
            .to(change { Rails.cache.read(:setting_digest_custom_css) }.to(be_blank))
        end
      end

      context 'when updating other fields' do
        subject { described_class.new(site_contact_email: 'test@example.host') }

        it 'does not update digests' do
          expect { subject.save }
            .to(not_change { Rails.cache.read(:setting_digest_custom_css) })
        end
      end
    end
  end

  describe '#persisted?' do
    it { is_expected.to be_persisted }
  end
end
