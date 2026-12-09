export const PENDING_ADD_KEY = 'MA_PENDING_ADD';
export const PENDING_ADD_TTL_MS = 15 * 60 * 1000;

export type PendingAddMode = 'popup' | 'redirect';

export interface PendingAdd {
  state: string;
  nonce: string;
  mode: PendingAddMode;
  startedAt: number;
  originAccountId: string | null;
}

const isPendingAdd = (value: unknown): value is PendingAdd => {
  if (!value || typeof value !== 'object') return false;

  const candidate = value as Record<string, unknown>;

  return (
    typeof candidate.state === 'string' &&
    candidate.state.length > 0 &&
    typeof candidate.nonce === 'string' &&
    candidate.nonce.length > 0 &&
    (candidate.mode === 'popup' || candidate.mode === 'redirect') &&
    typeof candidate.startedAt === 'number'
  );
};

export const savePendingAdd = (
  pending: Omit<PendingAdd, 'startedAt'> & { startedAt?: number },
): boolean => {
  try {
    window.localStorage.setItem(
      PENDING_ADD_KEY,
      JSON.stringify({
        ...pending,
        startedAt: pending.startedAt ?? Date.now(),
      }),
    );
    return true;
  } catch {
    return false;
  }
};

export const clearPendingAdd = (state?: string): void => {
  try {
    if (state !== undefined && readPendingAdd()?.state !== state) return;

    window.localStorage.removeItem(PENDING_ADD_KEY);
  } catch {}
};

export const readPendingAdd = (): PendingAdd | null => {
  let raw: string | null;

  try {
    raw = window.localStorage.getItem(PENDING_ADD_KEY);
  } catch {
    return null;
  }

  if (!raw) return null;

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }

  if (
    !isPendingAdd(parsed) ||
    Date.now() - parsed.startedAt > PENDING_ADD_TTL_MS ||
    parsed.startedAt > Date.now() + 60 * 1000
  ) {
    try {
      window.localStorage.removeItem(PENDING_ADD_KEY);
    } catch {}
    return null;
  }

  return parsed;
};
