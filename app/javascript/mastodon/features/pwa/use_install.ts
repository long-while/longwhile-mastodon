import { useCallback, useSyncExternalStore } from 'react';

import { openModal } from 'mastodon/actions/modal';
import { useAppDispatch } from 'mastodon/store';

import {
  currentInstallMode,
  dismissInstallBanner,
  promptInstall,
  subscribeInstall,
} from './install_prompt';
import type { InstallMode } from './install_prompt';

const getServerSnapshot = (): InstallMode => 'unavailable';

export const useInstallMode = (): InstallMode =>
  useSyncExternalStore(subscribeInstall, currentInstallMode, getServerSnapshot);

export type InstallGuidePlatform = 'ios' | 'android';

export const useStartInstallWithGuide = () => {
  const dispatch = useAppDispatch();

  return useCallback(
    async (mode: InstallMode) => {
      const openGuide = (platform: InstallGuidePlatform) => {
        dispatch(
          openModal({ modalType: 'INSTALL_GUIDE', modalProps: { platform } }),
        );
      };

      if (mode === 'ios') {
        dismissInstallBanner();
        openGuide('ios');
        return;
      }

      if (mode === 'prompt') {
        const outcome = await promptInstall();
        if (outcome !== 'unavailable') {
          dismissInstallBanner();
          return;
        }
      }

      openGuide('android');
    },
    [dispatch],
  );
};

export const useStartInstall = () => {
  const dispatch = useAppDispatch();

  return useCallback(
    async (mode: InstallMode) => {
      if (mode === 'ios') {
        dismissInstallBanner();
        dispatch(openModal({ modalType: 'INSTALL_GUIDE', modalProps: {} }));
        return;
      }

      if (mode !== 'prompt') return;

      const outcome = await promptInstall();
      if (outcome !== 'unavailable') dismissInstallBanner();
    },
    [dispatch],
  );
};
