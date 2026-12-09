import { useCallback } from 'react';

import { FormattedMessage } from 'react-intl';

import DeviceMobileDownIcon from '@/styles/bird-theme-svg/device-mobile-down.svg?react';
import { Icon } from 'mastodon/components/icon';
import { useAppSelector } from 'mastodon/store';

import { isStandalone } from '../install_prompt';
import { useInstallMode, useStartInstallWithGuide } from '../use_install';

export const useShowHeaderInstall = (): boolean => {
  const mobileLayout = useAppSelector(
    (state) => state.meta.get('layout') === 'mobile',
  );

  return mobileLayout && !isStandalone();
};

export const HeaderInstallButton: React.FC = () => {
  const mode = useInstallMode();
  const startInstall = useStartInstallWithGuide();

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      void startInstall(mode);
    },
    [mode, startInstall],
  );

  return (
    <button
      type='button'
      className='column-header__install'
      onClick={handleClick}
    >
      <Icon
        id='header-install-app'
        icon={DeviceMobileDownIcon}
        className='column-header__install-icon'
      />
      <FormattedMessage id='pwa.install_link' defaultMessage='Install app' />
    </button>
  );
};
