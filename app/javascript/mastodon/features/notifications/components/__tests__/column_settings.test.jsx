import { Map as ImmutableMap } from 'immutable';

import pushReducer from 'mastodon/reducers/push_notifications';
import settingsReducer from 'mastodon/reducers/settings';
import { render, screen } from 'mastodon/test_helpers';

import ColumnSettings from '../column_settings';

vi.mock('../policy_controls', () => ({ PolicyControls: () => null }));

const notificationSettings = () =>
  settingsReducer(undefined, { type: '@@INIT' }).get('notifications');

const subscribedPush = (overrides = {}) =>
  pushReducer(undefined, { type: '@@INIT' })
    .set('browserSupport', true)
    .set('isSubscribed', true)
    .set('subscription', ImmutableMap({ id: 1, endpoint: 'e' }))
    .merge(overrides);

const renderSettings = (props = {}) =>
  render(
    <ColumnSettings
      settings={notificationSettings()}
      pushSettings={subscribedPush()}
      onChange={vi.fn()}
      onClear={vi.fn()}
      onRetryPush={vi.fn()}
      pushSupported
      browserSupport
      browserPermission='granted'
      alertsEnabled={false}
      {...props}
    />,
  );

describe('notification column settings', () => {
  it('offers desktop toggles for quotes, edits of quoted posts, moderation warnings and announcements', () => {
    const { container } = renderSettings();

    ['quote', 'quoted_update', 'moderation_warning', 'announcement'].forEach((type) => {
      const section = container.querySelector(`[aria-labelledby="notifications-${type.replace(/_/g, '-')}"]`);

      expect(section).not.toBeNull();
      expect(section.querySelector(`#setting-toggle-notifications_desktop-alerts-${type}`)).not.toBeNull();
    });
  });

  it('offers push toggles only for the kinds the web app receives', () => {
    const { container } = renderSettings();
    const pushTypes = [...container.querySelectorAll('[id^="setting-toggle-notifications_push-alerts-"]')]
      .map((input) => input.id.replace('setting-toggle-notifications_push-alerts-', ''));

    expect(pushTypes.sort()).toEqual(['announcement', 'follow', 'follow_request', 'mention']);
  });

  it('turns the new push toggles on by default', () => {
    const { container } = renderSettings();

    expect(container.querySelector('#setting-toggle-notifications_push-alerts-announcement').checked).toBe(true);
  });

  it('says that mentions include direct messages', () => {
    renderSettings();

    expect(screen.getByText('Mentions and direct messages:')).not.toBeNull();
  });

  it('explains why push could not be turned on', () => {
    renderSettings({ pushSettings: subscribedPush({ isSubscribed: false, error: 'server' }) });

    expect(screen.getByRole('alert').textContent).toContain('Could not register push notifications');
  });

  it('does not repeat the denied warning that is already shown above', () => {
    renderSettings({ browserPermission: 'denied', alertsEnabled: true });

    expect(screen.queryByRole('alert')).toBeNull();
  });
});
