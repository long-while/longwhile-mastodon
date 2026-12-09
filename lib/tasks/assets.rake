# frozen_string_literal: true

STATIC_PAGE_LOCALE = :ko

def render_static_page(action, dest:, **opts)
  html = I18n.with_locale(STATIC_PAGE_LOCALE) { ApplicationController.render(action, opts) }
  File.write(dest, html)
end

namespace :assets do
  desc 'Generate static pages'
  task generate_static_pages: :environment do
    FileUtils.mkdir_p(Rails.public_path.join('assets'))
    render_static_page 'errors/500', layout: 'error', dest: Rails.public_path.join('assets', '500.html')
    render_static_page 'errors/maintenance', layout: 'maintenance', dest: Rails.public_path.join('assets', 'maintenance.html')
  end
end

if Rake::Task.task_defined?('assets:precompile')
  Rake::Task['assets:precompile'].enhance do
    # Vite integration
    Vite.tasks.precompile

    Rake::Task['assets:generate_static_pages'].invoke
  end
end

if Rake::Task.task_defined?('assets:clobber')
  Rake::Task['assets:clobber'].enhance do
    # Vite integration
    Vite.tasks.clobber
  end
end
