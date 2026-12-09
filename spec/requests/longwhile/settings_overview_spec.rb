# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Settings overview' do
  def overview
    response.parsed_body.at_css('.settings-list .settings-overview')
  end

  def top_rows
    overview.css('li.settings-overview__item:not([hidden]) > a.settings-overview__link').pluck('href')
  end

  def child_rows
    overview.css('li.settings-overview__item--child[hidden] > a.settings-overview__link').pluck('href')
  end

  def active_rows
    overview.css('li.settings-overview__item--active > a').pluck('href')
  end

  def toggle_bar
    response.parsed_body.at_css('.sidebar__toggle')
  end

  def heading_back
    response.parsed_body.at_css('.content__heading a.content__heading__back')
  end

  def menu_rows
    response.parsed_body.css('.settings-menu a.settings-menu__link').pluck('href')
  end

  context 'with a regular user' do
    let(:user) { Fabricate(:user) }

    before { sign_in user }

    it 'lists only the top-level screens in the order the owner asked for and keeps the rest folded' do
      get '/settings'

      expect(response).to have_http_status(200)
      expect(top_rows).to eq [settings_profile_path, settings_display_path, settings_notifications_path, settings_account_menu_path, destroy_user_session_path]
      expect(child_rows).to include(filters_path, edit_user_registration_path, settings_login_activities_path, settings_multi_accounts_path, settings_delete_path)
      expect(overview.css('a').pluck('href')).to_not include(admin_accounts_path(origin: 'local'), invites_path, root_path, settings_admin_menu_path)
      expect(overview.css('.settings-overview__list').size).to eq 1
      expect(overview.css('.settings-overview__heading, h2')).to be_empty
    end

    it 'links to the follow cleanup screen of the web app and keeps the account group searchable' do
      get '/settings'

      row = overview.at_css("a.settings-overview__link[href='/follow_cleanup']")
      expect(row.text).to include I18n.t('settings.follow_cleanup', locale: :ko)
      expect(row.at_css('svg.tabler-arrow-up-right')).to be_present
      words = row.ancestors('li').first['data-settings-search-words'].split
      expect(words).to include('맞팔', I18n.t('settings.account', locale: :ko))
    end

    it 'marks account deletion and logout as red rows and keeps logout a delete request' do
      get '/settings'

      expect(overview.css('.settings-overview__item--danger a').pluck('href')).to eq [settings_delete_path, destroy_user_session_path]
      expect(overview.at_css("a[href='#{destroy_user_session_path}']")['data-method']).to eq 'delete'
    end

    it 'puts the settings search above the list and tags each row with the settings inside it' do
      get '/settings'

      page = response.parsed_body
      expect(page.at_css('.settings-list .settings-search input[type=search][data-settings-search]')['placeholder']).to eq I18n.t('settings.search.placeholder', locale: :ko)
      expect(page.at_css('.settings-search ~ .settings-overview')).to be_present

      profile_row = overview.at_css("a[href='#{settings_profile_path}']").ancestors('li').first
      expect(JSON.parse(profile_row['data-settings-search-labels'])).to include(I18n.t('simple_form.labels.defaults.private_account', locale: :ko))
      expect(profile_row['data-settings-search-words']).to include('프로텍트')
      expect(profile_row.at_css('.settings-overview__match[hidden]')).to be_present
    end

    it 'keeps the page class and the admin layout class apart on the body' do
      get '/settings'

      expect(response.parsed_body.at_css('body')['class'].split).to include('settings-overview-page', 'admin')
    end

    it 'does not put ids on the rows' do
      get '/settings'

      expect(overview.css('[id]')).to be_empty
    end

    it 'puts the way back to the app in the list header instead of a mobile bar on the first screen' do
      get '/settings'

      expect(toggle_bar).to be_nil
      header = response.parsed_body.at_css('.settings-list__header')
      expect(header.at_css('a.settings-list__back')['href']).to eq root_path
      expect(header.at_css('a.settings-list__back').text).to include I18n.t('settings.back', locale: :ko)
      expect(header.at_css('.settings-list__title').text.strip).to eq I18n.t('settings.menu.title', locale: :ko)
      expect(active_rows).to be_empty
    end

    it 'shows the way back to the overview, the screen title and the way to the app on a top-level screen' do
      get '/settings/profile'

      expect(toggle_bar.at_css('a.sidebar__toggle__back')['href']).to eq settings_path
      expect(toggle_bar.at_css('.sidebar__toggle__title').text.strip).to eq I18n.t('settings.profile', locale: :ko)
      expect(toggle_bar.at_css('a.sidebar__toggle__app')['href']).to eq root_path
      expect(heading_back).to be_nil
      expect(active_rows).to eq [settings_profile_path]
    end

    it 'calls the list header link a way back to the app, not to Mastodon' do
      get '/settings/profile'

      expect(response.body).to include I18n.t('settings.back', locale: :ko)
      expect(response.body).to_not include '마스토돈으로 돌아가기'
    end

    it 'opens the account group screen with every account item, no descriptions and the way back to the overview' do
      get settings_account_menu_path

      expect(response).to have_http_status(200)
      expect(menu_rows).to eq [edit_user_registration_path, settings_login_activities_path, settings_multi_accounts_path, '/follow_cleanup',
                               settings_applications_path, statuses_cleanup_path, settings_export_path, settings_delete_path]
      page = response.parsed_body
      expect(page.at_css('.settings-menu__intro, .settings-menu__description')).to be_nil
      expect(page.at_css("a.settings-menu__link[href='#{settings_multi_accounts_path}']").text).to include I18n.t('settings.multi_accounts', locale: :ko)
      expect(page.css('.settings-menu__item--danger a').pluck('href')).to eq [settings_delete_path]
      expect(toggle_bar.at_css('a.sidebar__toggle__back')['href']).to eq settings_path
      expect(active_rows).to eq [settings_account_menu_path]
    end

    it 'keeps the account row lit and goes back to the account group from an account screen' do
      get edit_user_registration_path

      expect(active_rows).to eq [settings_account_menu_path]
      expect(toggle_bar.at_css('a.sidebar__toggle__back')['href']).to eq settings_account_menu_path
      expect(heading_back['href']).to eq settings_account_menu_path
    end

    it 'puts the muted words row on the display screen and treats the muted words as part of it' do
      get settings_display_path

      expect(response.parsed_body.css('.settings-menu--inline a.settings-menu__link').pluck('href')).to eq [filters_path]
      expect(heading_back).to be_nil

      get filters_path

      expect(active_rows).to eq [settings_display_path]
      expect(toggle_bar.at_css('a.sidebar__toggle__back')['href']).to eq settings_display_path
      expect(heading_back['href']).to eq settings_display_path
    end

    it 'does not open the admin group screen' do
      get settings_admin_menu_path

      expect(response).to have_http_status(403)
    end
  end

  context 'with a regular user who can invite' do
    let(:user) { Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:invite_users])) }

    before { sign_in user }

    it 'shows the invites right after the account' do
      get '/settings'

      expect(top_rows).to eq [settings_profile_path, settings_display_path, settings_notifications_path, settings_account_menu_path, invites_path, destroy_user_session_path]
    end
  end

  context 'with an admin' do
    let(:user) { Fabricate(:owner_user) }

    before { sign_in user }

    it 'puts the invites on their own row before the admin group, which is findable by its name' do
      get '/settings'

      expect(top_rows).to eq [settings_profile_path, settings_display_path, settings_notifications_path, settings_account_menu_path,
                              invites_path, settings_admin_menu_path, destroy_user_session_path]
      expect(child_rows).to include(admin_accounts_path(origin: 'local'), admin_settings_path)
      expect(child_rows).to_not include(invites_path)
      row = overview.at_css("a.settings-overview__link[href='#{admin_settings_path}']").ancestors('li').first
      expect(row['data-settings-search-words'].split).to include(I18n.t('admin.title', locale: :ko))
    end

    it 'opens the admin group screen with the operation screens in the order the owner asked for' do
      get settings_admin_menu_path

      expect(response).to have_http_status(200)
      expect(menu_rows).to eq [admin_settings_path, admin_accounts_path(origin: 'local'), admin_direct_messages_path, admin_roles_path,
                               admin_announcements_path, admin_custom_emojis_path, admin_reports_path, admin_dashboard_path]
      expect(active_rows).to eq [settings_admin_menu_path]
      expect(response.parsed_body.at_css('.admin-wrapper.admin-wrapper--wide')).to be_nil
    end

    it 'keeps the admin row lit on admin screens outside the menu and goes back to the admin group' do
      get admin_webhooks_path

      expect(active_rows).to eq [settings_admin_menu_path]
      expect(toggle_bar.at_css('a.sidebar__toggle__back')['href']).to eq settings_admin_menu_path
      expect(response.parsed_body.at_css('.admin-wrapper.admin-wrapper--wide')).to be_present
    end
  end

  context 'with a moderator' do
    let(:user) { Fabricate(:moderator_user) }

    before { sign_in user }

    it 'lists only the operation screens the role may open and keeps the mobile bar on them' do
      get settings_admin_menu_path

      expect(menu_rows).to include(admin_reports_path)
      expect(menu_rows).to_not include(admin_settings_path, invites_path)

      get admin_reports_path

      expect(response).to have_http_status(200)
      expect(toggle_bar.at_css('a.sidebar__toggle__back')['href']).to eq settings_admin_menu_path
      expect(toggle_bar.at_css('.sidebar__toggle__title').text.strip).to eq I18n.t('admin.reports.title', locale: :ko)
    end
  end

  context 'with screens whose title carries more than a name' do
    let(:user) { Fabricate(:owner_user) }

    before { sign_in user }

    it 'puts the whole title of the deletion screen in the mobile bar' do
      get settings_delete_path

      expect(toggle_bar.at_css('.sidebar__toggle__title').text.strip).to include(user.account.local_username_and_domain)
    end

    it 'keeps the webhook heading with its endpoint next to the short bar title' do
      webhook = Fabricate(:webhook)

      get admin_webhook_path(webhook)

      expect(toggle_bar.at_css('.sidebar__toggle__title').text.strip).to eq I18n.t('admin.webhooks.title', locale: :ko)
      heading = response.parsed_body.at_css('.content__heading__row > h1')
      expect(heading.at_css('small')).to be_present
      expect(heading.text).to include(webhook.url)
    end
  end

  describe 'signed-in devices' do
    let(:user) { Fabricate(:user) }
    let!(:other_session) { Fabricate(:session_activation, user: user) }

    before { sign_in user }

    it 'lists them on the sign-in history screen with a way to sign each one out' do
      get settings_login_activities_path

      expect(response).to have_http_status(200)
      list = response.parsed_body.at_css('.device-list')
      expect(list.css("a.device-list__revoke[href='#{settings_session_path(other_session)}']")).to be_present
    end

    it 'no longer puts them on the account screen' do
      get edit_user_registration_path

      expect(response).to have_http_status(200)
      expect(response.body).to_not include settings_session_path(other_session)
    end

    it 'comes back to the sign-in history screen after signing a device out' do
      delete settings_session_path(other_session)

      expect(response).to redirect_to(settings_login_activities_path)
      expect { other_session.reload }.to raise_error(ActiveRecord::RecordNotFound)
    end
  end
end
