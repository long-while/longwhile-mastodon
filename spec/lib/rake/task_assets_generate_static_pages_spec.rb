# frozen_string_literal: true

require 'rails_helper'
require 'rake'

RSpec::Matchers.define_negated_matcher :not_include, :include

RSpec.describe Rake::Task do
  describe 'assets:generate_static_pages' do
    subject { described_class['assets:generate_static_pages'] }

    let(:public_dir) { Pathname.new(Dir.mktmpdir) }

    before do
      Rails.application.load_tasks unless described_class.tasks.any?
      subject.reenable
      allow(Rails).to receive(:public_path).and_return(public_dir)
    end

    after { FileUtils.remove_entry(public_dir) }

    it 'writes the error page in Korean even outside a request' do
      I18n.with_locale(:en) { subject.invoke }

      page = public_dir.join('assets', '500.html').read
      expect(page).to include(I18n.t('errors.go_home', locale: :ko))
      expect(page).to_not include('Go home')
      expect(page).to include('/work-in-progress.png').and(not_include('/oops'))
    end

    it 'writes a self-contained maintenance page for nginx to serve while the web process is down' do
      subject.invoke

      page = public_dir.join('assets', 'maintenance.html').read
      expect(page).to include(I18n.t('errors.maintenance.title', locale: :ko))
      expect(page).to include('http-equiv="refresh"')
      expect(page).to_not include('/packs/')
      expect(page).to include('/work-in-progress.png').and(not_include('/oops'))
    end
  end
end
