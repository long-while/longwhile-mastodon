import { isStandaloneDisplay } from 'mastodon/utils/display_mode';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallMode = 'installed' | 'prompt' | 'ios' | 'unavailable';

export const INSTALL_BANNER_FIRST_VISIT = 2;
export const INSTALL_BANNER_LAST_VISIT = 6;

const KEY_VISITS = 'lw:pwa:visits';
const KEY_VISIT_COUNTED = 'lw:pwa:visit-counted';
const KEY_INSTALL_DISMISSED = 'lw:pwa:install-banner-dismissed';
const KEY_PUSH_HINT_DISMISSED = 'lw:pwa:push-hint-dismissed';
const KEY_INSTALLED = 'lw:pwa:installed';

export interface PlatformSnapshot {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
  hasDeferredPrompt: boolean;
  installedHere: boolean;
}

export const isIOS = ({
  userAgent,
  maxTouchPoints,
}: Pick<PlatformSnapshot, 'userAgent' | 'maxTouchPoints'>) =>
  /iPhone|iPad|iPod/.test(userAgent) ||
  (userAgent.includes('Macintosh') && maxTouchPoints > 1);

export const detectInstallMode = (snapshot: PlatformSnapshot): InstallMode => {
  if (snapshot.standalone) return 'installed';
  if (snapshot.hasDeferredPrompt) return 'prompt';
  if (isIOS(snapshot)) return 'ios';
  if (snapshot.installedHere) return 'installed';

  return 'unavailable';
};

export const canOfferInstall = (mode: InstallMode) =>
  mode === 'prompt' || mode === 'ios';

export const shouldShowInstallBanner = ({
  mode,
  dismissed,
  visits,
}: {
  mode: InstallMode;
  dismissed: boolean;
  visits: number;
}) =>
  canOfferInstall(mode) &&
  !dismissed &&
  visits >= INSTALL_BANNER_FIRST_VISIT &&
  visits <= INSTALL_BANNER_LAST_VISIT;

export const shouldShowPushHint = ({
  standalone,
  pushSupported,
  permission,
  dismissed,
}: {
  standalone: boolean;
  pushSupported: boolean;
  permission: NotificationPermission | 'unsupported';
  dismissed: boolean;
}) => standalone && pushSupported && permission === 'default' && !dismissed;

const local = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const session = (): Storage | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

const readFlag = (key: string) => {
  try {
    return local()?.getItem(key) === '1';
  } catch {
    return false;
  }
};

const writeFlag = (key: string) => {
  try {
    local()?.setItem(key, '1');
  } catch {}
};

export const countVisit = (): number => {
  try {
    const store = local();
    const tab = session();
    const current = Number.parseInt(store?.getItem(KEY_VISITS) ?? '0', 10) || 0;

    if (!store || tab?.getItem(KEY_VISIT_COUNTED) === '1') return current;

    const next = current + 1;
    store.setItem(KEY_VISITS, String(next));
    tab?.setItem(KEY_VISIT_COUNTED, '1');

    return next;
  } catch {
    return 0;
  }
};

export const isInstallBannerDismissed = () => readFlag(KEY_INSTALL_DISMISSED);
export const dismissInstallBanner = () => {
  writeFlag(KEY_INSTALL_DISMISSED);
};
export const isPushHintDismissed = () => readFlag(KEY_PUSH_HINT_DISMISSED);
export const dismissPushHint = () => {
  writeFlag(KEY_PUSH_HINT_DISMISSED);
};

type Listener = () => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedNow = false;
let captureInstalled = false;
const listeners = new Set<Listener>();

const notify = () => {
  listeners.forEach((listener) => {
    listener();
  });
};

export const subscribeInstall = (listener: Listener) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

export const isStandalone = isStandaloneDisplay;

export const currentInstallMode = (): InstallMode =>
  detectInstallMode({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone: isStandalone(),
    hasDeferredPrompt: deferredPrompt !== null,
    installedHere: installedNow || readFlag(KEY_INSTALLED),
  });

export const captureInstallPrompt = () => {
  if (captureInstalled || typeof window === 'undefined') return;
  captureInstalled = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    installedNow = true;
    writeFlag(KEY_INSTALLED);
    notify();
  });
};

export const promptInstall = async (): Promise<
  'accepted' | 'dismissed' | 'unavailable'
> => {
  const event = deferredPrompt;
  if (!event) return 'unavailable';

  deferredPrompt = null;

  try {
    await event.prompt();
    const { outcome } = await event.userChoice;

    return outcome;
  } catch {
    return 'unavailable';
  } finally {
    notify();
  }
};

export const resetInstallPromptForTests = () => {
  deferredPrompt = null;
  installedNow = false;
  captureInstalled = false;
  listeners.clear();
};
