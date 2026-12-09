import type { MultiAccountEntry } from '../types/multi_account';

export const PUSH_TARGET_PARAM = 'ma_for';
const PENDING_KEY = 'MA_PUSH_TARGET';

export interface PushTarget {
  accountId: string;
  path: string;
}

type LocationParts = Pick<Location, 'pathname' | 'search' | 'hash'>;

export const takePushTargetFromLocation = (
  location: LocationParts,
  replace: (url: string) => void,
): PushTarget | null => {
  const params = new URLSearchParams(location.search);
  const accountId = params.get(PUSH_TARGET_PARAM);

  if (!accountId) return null;

  params.delete(PUSH_TARGET_PARAM);

  const query = params.toString();
  const path = `${location.pathname}${query ? `?${query}` : ''}${location.hash}`;

  replace(path);

  return /^\d+$/.test(accountId) ? { accountId, path } : null;
};

export const stashPendingPushTarget = (target: PushTarget): void => {
  try {
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(target));
  } catch {}
};

export const clearPendingPushTarget = (): void => {
  try {
    window.sessionStorage.removeItem(PENDING_KEY);
  } catch {}
};

export const takePendingPushPath = (me: string | null): string | null => {
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    window.sessionStorage.removeItem(PENDING_KEY);

    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<PushTarget> | null;

    return me &&
      parsed?.accountId === me &&
      typeof parsed.path === 'string' &&
      parsed.path.startsWith('/') &&
      !parsed.path.startsWith('//')
      ? parsed.path
      : null;
  } catch {
    return null;
  }
};

export interface OtherAccountDeps {
  loadStored: () => Promise<Record<string, MultiAccountEntry>>;
  register: (entry: MultiAccountEntry) => void;
  switchTo: (accountId: string) => Promise<unknown>;
  goHome: () => void;
}

export const openTargetInOtherAccount = async (
  target: PushTarget,
  deps: OtherAccountDeps,
): Promise<void> => {
  try {
    const entry = (await deps.loadStored())[target.accountId];

    if (!entry) {
      deps.goHome();
      return;
    }

    deps.register(entry);
    stashPendingPushTarget(target);
    await deps.switchTo(target.accountId);
  } catch (error) {
    console.warn('[push] could not open the notification in its account', {
      accountId: target.accountId,
      error,
    });
    clearPendingPushTarget();
    deps.goHome();
  }
};
