export const SESSION_HOME_PATH = '/home';

export const openHomeForNewSession = (): void => {
  if (typeof window === 'undefined') return;

  window.location.replace(SESSION_HOME_PATH);
};
