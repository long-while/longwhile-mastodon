# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Admin menu' do
  def sidebar_hrefs
    response.parsed_body.css('.sidebar a').pluck('href')
  end

  %w(Owner Moderator).each do |role|
    it "offers the dashboard and the reports to the #{role.downcase} inside the admin area" do
      sign_in Fabricate(:user, role: UserRole.find_by(name: role))

      get admin_accounts_path

      expect(sidebar_hrefs).to include(admin_dashboard_path, admin_reports_path)
    end
  end

  it 'offers the invites to the owner as a top-level entry' do
    sign_in Fabricate(:user, role: UserRole.find_by(name: 'Owner'))

    get settings_profile_path

    expect(sidebar_hrefs).to include(invites_path)
    expect(response.parsed_body.css(".sidebar li.settings-overview__item--child a[href='#{invites_path}']")).to be_empty
  end

  it 'lists the admin items in the order the owner asked for, without Sidekiq or PgHero' do
    sign_in Fabricate(:user, role: UserRole.find_by(name: 'Owner'))

    get admin_accounts_path

    expected = [admin_settings_path, admin_accounts_path(origin: 'local'), admin_direct_messages_path, admin_roles_path,
                admin_announcements_path, admin_custom_emojis_path, admin_reports_path, admin_dashboard_path]
    expect(sidebar_hrefs & expected).to eq(expected)
    expect(sidebar_hrefs.count(invites_path)).to eq(1)
    expect(sidebar_hrefs).to_not include(sidekiq_path, pghero_path)
  end

  it 'keeps the invites as a top-level entry for a regular user who can invite' do
    sign_in Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:invite_users]))

    get settings_profile_path

    expect(sidebar_hrefs).to include(invites_path)
  end

  it 'offers neither to a regular user' do
    sign_in Fabricate(:user)

    get settings_profile_path

    expect(sidebar_hrefs).to_not include(admin_dashboard_path, admin_reports_path)
  end
end
