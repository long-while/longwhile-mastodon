import { decode as decodeBase64 } from './base64';
import { isStandaloneDisplay } from './display_mode';

export const urlBase64ToUint8Array = (base64String: string): Uint8Array => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');

  return decodeBase64(base64);
};

export const supportsPushNotifications = (): boolean =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  typeof PushSubscription !== 'undefined' &&
  'getKey' in PushSubscription.prototype;

export const isIOSDevice = (): boolean => {
  if (typeof navigator === 'undefined') return false;

  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return true;

  return (
    navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1
  );
};

export type PushAvailability =
  | 'available'
  | 'unsupported'
  | 'ios_tab'
  | 'denied';

export const pushAvailability = (): PushAvailability => {
  if (isIOSDevice() && !isStandaloneDisplay()) return 'ios_tab';
  if (!supportsPushNotifications()) return 'unsupported';
  if (
    typeof Notification !== 'undefined' &&
    Notification.permission === 'denied'
  )
    return 'denied';

  return 'available';
};

export const subscribeBrowser = (
  registration: ServiceWorkerRegistration,
  applicationServerKey: string,
): Promise<PushSubscription> =>
  registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(
      applicationServerKey,
    ) as BufferSource,
  });

export const unsubscribeBrowser = async (
  registration: ServiceWorkerRegistration,
): Promise<ServiceWorkerRegistration> => {
  const subscription = await registration.pushManager.getSubscription();

  if (subscription) await subscription.unsubscribe();

  return registration;
};

export const usesServerKey = (
  subscription: PushSubscription,
  applicationServerKey: string,
): boolean => {
  const current = subscription.options.applicationServerKey;
  if (!current) return false;

  return (
    new Uint8Array(current).toString() ===
    urlBase64ToUint8Array(applicationServerKey).toString()
  );
};

export interface PushSubscriptionData {
  alerts?: Record<string, boolean>;
  policy?: string;
}

export const buildSubscriptionParams = (
  subscription: PushSubscription,
  data?: PushSubscriptionData | null,
) => ({
  subscription: { ...subscription.toJSON(), standard: true },
  ...(data ? { data } : {}),
});

const OPT_OUT_KEY = 'ma_push_opt_out';

const optOutKeyFor = (accountId?: string | null): string =>
  accountId ? `${OPT_OUT_KEY}:${accountId}` : OPT_OUT_KEY;

export const isPushOptedOut = (accountId?: string | null): boolean => {
  try {
    if (accountId) {
      const own = window.localStorage.getItem(optOutKeyFor(accountId));
      if (own !== null) return own === '1';
    }

    return window.localStorage.getItem(OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
};

export const setPushOptedOut = (
  optedOut: boolean,
  accountId?: string | null,
): void => {
  try {
    const key = optOutKeyFor(accountId);

    if (optedOut) {
      window.localStorage.setItem(key, '1');
    } else if (accountId) {
      window.localStorage.setItem(key, '0');
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {}
};
