import { outerPathFor } from 'mastodon/features/settings_frame/paths';
import { layoutFromWindow } from 'mastodon/is_mobile';

export const NOTIFICATION_SETTINGS_PATH = '/settings/notifications';

export const notificationSettingsInAppPath = (
  multiColumn?: boolean,
): string | null => {
  if (multiColumn || layoutFromWindow() !== 'single-column') return null;

  return outerPathFor(NOTIFICATION_SETTINGS_PATH);
};

export const openNotificationSettings = (): void => {
  window.location.assign(NOTIFICATION_SETTINGS_PATH);
};
