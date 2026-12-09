import type { ReactNode } from 'react';

import type * as IsMobile from 'mastodon/is_mobile';
import { render, screen } from 'mastodon/test_helpers';

import { Notifications } from '../index';

const dispatch = vi.fn();
const state = {
  notificationGroups: {
    isLoading: false,
    readMarkerId: '0',
    mergedNotifications: 'ok',
  },
};

vi.mock('mastodon/store', () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: (selector: (s: unknown) => unknown) => selector(state),
}));

vi.mock('mastodon/selectors/notifications', () => ({
  selectNotificationGroups: () => [],
  selectUnreadNotificationGroupsCount: () => 0,
  selectPendingNotificationGroupsCount: () => 0,
  selectAnyPendingNotification: () => false,
}));

vi.mock('mastodon/selectors/settings', () => ({
  selectNeedsNotificationPermission: () => false,
  selectSettingsNotificationsShowUnread: () => false,
  selectSettingsNotificationsQuickFilterActive: () => 'all',
}));

vi.mock('mastodon/actions/notification_groups', () => ({
  fetchNotificationsGap: vi.fn(),
  updateScrollPosition: vi.fn(),
  loadPending: vi.fn(),
  markNotificationsAsRead: vi.fn(),
  mountNotifications: vi.fn(),
  unmountNotifications: vi.fn(),
  setNotificationsFilter: vi.fn(),
}));

vi.mock('../../../components/column_header', () => ({
  ColumnHeader: ({
    extraButton,
    children,
  }: {
    extraButton?: ReactNode;
    children?: ReactNode;
  }) => (
    <div>
      <div data-testid='extra'>{extraButton}</div>
      {children ? <div data-testid='column-settings'>{children}</div> : null}
    </div>
  ),
}));

vi.mock('../../../components/column', () => ({
  Column: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock('../../../components/scrollable_list', () => ({ default: () => null }));
vi.mock('../filter_bar', () => ({ FilterBar: () => null }));
vi.mock('../../notifications/components/filtered_notifications_banner', () => ({
  FilteredNotificationsBanner: () => null,
  FilteredNotificationsIconButton: () => null,
}));
vi.mock(
  '../../notifications/components/notifications_permission_banner',
  () => ({
    default: () => null,
  }),
);
vi.mock('../../notifications/containers/column_settings_container', () => ({
  default: () => <div data-testid='policy-controls' />,
}));
vi.mock('react-helmet', () => ({ Helmet: () => null }));

const layout = vi.hoisted(() => ({ current: 'mobile' }));
vi.mock('mastodon/is_mobile', async (importOriginal) => ({
  ...(await importOriginal<typeof IsMobile>()),
  layoutFromWindow: () => layout.current,
}));

describe('Notifications column header', () => {
  it('links to the notification preferences instead of opening the column settings', () => {
    layout.current = 'mobile';
    render(<Notifications />);

    const link = screen.getByRole('link', { name: 'Preferences' });
    expect(link.getAttribute('href')).toBe('/settings/notifications');
    expect(link.querySelector('svg.icon-notification-settings')).not.toBeNull();
    expect(link.querySelector('.icon-cog, .icon-sliders')).toBeNull();

    expect(screen.queryByTestId('column-settings')).toBeNull();
    expect(screen.queryByTestId('policy-controls')).toBeNull();
  });

  it('opens the notification preferences inside the app on the single-column PC layout', () => {
    layout.current = 'single-column';
    render(<Notifications />);

    const link = screen.getByRole('link', { name: 'Preferences' });
    expect(link.getAttribute('href')).toBe('/config/settings/notifications');
  });

  it('has no preferences link for a signed-out visitor', () => {
    render(<Notifications />, { signedIn: false });

    expect(screen.queryByRole('link', { name: 'Preferences' })).toBeNull();
  });
});
