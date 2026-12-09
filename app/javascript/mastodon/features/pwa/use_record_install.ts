import { useEffect } from 'react';

import { changeSetting } from 'mastodon/actions/settings';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { isMobileDevice } from './desktop_promo';
import { isStandalone } from './install_prompt';

interface SettingsReader {
  getIn: (path: string[]) => unknown;
}

export const useInstalledMark = (): boolean =>
  useAppSelector(
    (state) =>
      !!(state.settings as SettingsReader).getIn(['pwa', 'installedAt']),
  );

export const useRecordInstall = () => {
  const dispatch = useAppDispatch();
  const marked = useInstalledMark();

  useEffect(() => {
    if (marked || !isStandalone()) return;
    if (
      !isMobileDevice({
        userAgent: navigator.userAgent,
        maxTouchPoints: navigator.maxTouchPoints,
      })
    )
      return;

    dispatch(changeSetting(['pwa', 'installedAt'], new Date().toISOString()));
  }, [dispatch, marked]);
};
