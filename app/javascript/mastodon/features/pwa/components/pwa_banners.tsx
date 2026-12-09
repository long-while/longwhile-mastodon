import { useCallback, useState, useSyncExternalStore } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import { Icon } from 'mastodon/components/icon';
import { openNotificationSettings } from 'mastodon/utils/notification_settings_link';

import {
  dismissUpdateNotice,
  getAvailableUpdate,
  reloadNow,
  subscribeUpdate,
} from '../app_update';
import {
  countVisit,
  dismissInstallBanner,
  dismissPushHint,
  isInstallBannerDismissed,
  isPushHintDismissed,
  isStandalone,
  shouldShowInstallBanner,
  shouldShowPushHint,
} from '../install_prompt';
import { useInstallMode, useStartInstall } from '../use_install';
import { useRecordInstall } from '../use_record_install';

const messages = defineMessages({
  dismiss: { id: 'pwa.dismiss', defaultMessage: 'Dismiss' },
  installTitle: {
    id: 'pwa.install_banner.title',
    defaultMessage: 'Install the app',
  },
  installHint: {
    id: 'pwa.install_banner.hint',
    defaultMessage: 'Open it from your home screen — no app store needed.',
  },
  installAction: { id: 'pwa.install_banner.action', defaultMessage: 'Install' },
  pushTitle: {
    id: 'pwa.push_hint.title',
    defaultMessage: 'Turn on notifications',
  },
  pushHint: {
    id: 'pwa.push_hint.hint',
    defaultMessage: 'Get new mentions and messages right away.',
  },
  pushAction: { id: 'pwa.push_hint.action', defaultMessage: 'Settings' },
  updateTitle: {
    id: 'pwa.update.title',
    defaultMessage: 'A new version is available',
  },
  updateHint: { id: 'pwa.update.hint', defaultMessage: 'Reload to apply it.' },
  updateAction: { id: 'pwa.update.action', defaultMessage: 'Reload' },
});

const getNoUpdate = () => null;

const notificationPermission = (): NotificationPermission | 'unsupported' =>
  typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;

const pushSupported = () =>
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  typeof window !== 'undefined' &&
  'PushManager' in window;

const Banner: React.FC<{
  title: string;
  hint: string;
  action: string;
  onAction: () => void;
  onDismiss: () => void;
}> = ({ title, hint, action, onAction, onDismiss }) => {
  const intl = useIntl();

  return (
    <div className='pwa-banner' role='status'>
      <div className='pwa-banner__text'>
        <strong>{title}</strong>
        <span className='pwa-banner__hint'>{hint}</span>
      </div>
      <button type='button' className='pwa-banner__action' onClick={onAction}>
        {action}
      </button>
      <button
        type='button'
        className='pwa-banner__close'
        onClick={onDismiss}
        aria-label={intl.formatMessage(messages.dismiss)}
        title={intl.formatMessage(messages.dismiss)}
      >
        <Icon id='times' icon={CloseIcon} />
      </button>
    </div>
  );
};

export const PwaBanners: React.FC = () => {
  const intl = useIntl();
  const mode = useInstallMode();
  const startInstall = useStartInstall();
  useRecordInstall();
  const update = useSyncExternalStore(
    subscribeUpdate,
    getAvailableUpdate,
    getNoUpdate,
  );
  const [visits] = useState(countVisit);
  const [installDismissed, setInstallDismissed] = useState(
    isInstallBannerDismissed,
  );
  const [pushDismissed, setPushDismissed] = useState(isPushHintDismissed);

  const handleDismissInstall = useCallback(() => {
    dismissInstallBanner();
    setInstallDismissed(true);
  }, []);

  const handleInstall = useCallback(() => {
    void startInstall(mode).then(() => {
      setInstallDismissed(isInstallBannerDismissed());
    });
  }, [mode, startInstall]);

  const handleDismissPush = useCallback(() => {
    dismissPushHint();
    setPushDismissed(true);
  }, []);

  const handleOpenPushSettings = useCallback(() => {
    dismissPushHint();
    setPushDismissed(true);
    openNotificationSettings();
  }, []);

  const handleReload = useCallback(() => {
    reloadNow();
  }, []);

  if (update) {
    return (
      <Banner
        title={intl.formatMessage(messages.updateTitle)}
        hint={intl.formatMessage(messages.updateHint)}
        action={intl.formatMessage(messages.updateAction)}
        onAction={handleReload}
        onDismiss={dismissUpdateNotice}
      />
    );
  }

  const showPushHint = shouldShowPushHint({
    standalone: isStandalone(),
    pushSupported: pushSupported(),
    permission: notificationPermission(),
    dismissed: pushDismissed,
  });

  if (showPushHint) {
    return (
      <Banner
        title={intl.formatMessage(messages.pushTitle)}
        hint={intl.formatMessage(messages.pushHint)}
        action={intl.formatMessage(messages.pushAction)}
        onAction={handleOpenPushSettings}
        onDismiss={handleDismissPush}
      />
    );
  }

  if (shouldShowInstallBanner({ mode, dismissed: installDismissed, visits })) {
    return (
      <Banner
        title={intl.formatMessage(messages.installTitle)}
        hint={intl.formatMessage(messages.installHint)}
        action={intl.formatMessage(messages.installAction)}
        onAction={handleInstall}
        onDismiss={handleDismissInstall}
      />
    );
  }

  return null;
};
