import { useCallback } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import DownloadIcon from '@/styles/bird-theme-svg/download.svg?react';
import { Icon } from 'mastodon/components/icon';
import { useAppSelector } from 'mastodon/store';

import { canOfferInstall } from '../install_prompt';
import { useInstallMode, useStartInstall } from '../use_install';

const messages = defineMessages({
  install: { id: 'pwa.install_link', defaultMessage: 'Install app' },
});

export const InstallAppLink: React.FC = () => {
  const intl = useIntl();
  const mode = useInstallMode();
  const startInstall = useStartInstall();
  const isMobileLayout = useAppSelector(
    (state) => state.meta.get('layout') === 'mobile',
  );

  const handleClick = useCallback(() => {
    void startInstall(mode);
  }, [mode, startInstall]);

  if (!isMobileLayout || !canOfferInstall(mode)) return null;

  return (
    <button
      type='button'
      className='column-link column-link--transparent column-link--install-app'
      onClick={handleClick}
    >
      <Icon
        id='install-app'
        icon={DownloadIcon}
        className='column-link__icon'
      />
      <span>{intl.formatMessage(messages.install)}</span>
    </button>
  );
};
