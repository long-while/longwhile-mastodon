import { isIOS } from './install_prompt';

export const DESKTOP_PROMO_MAX_ROUNDS = 3;
export const DESKTOP_PROMO_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000;

const KEY_DESKTOP_PROMO = 'lw:pwa:desktop-promo';

export interface DesktopPromoState {
  rounds: number;
  lastClosedAt: number | null;
}

const EMPTY_STATE: DesktopPromoState = { rounds: 0, lastClosedAt: null };

export const isMobileDevice = ({
  userAgent,
  maxTouchPoints,
}: {
  userAgent: string;
  maxTouchPoints: number;
}) => isIOS({ userAgent, maxTouchPoints }) || /Android/i.test(userAgent);

export const shouldShowDesktopPromo = ({
  state,
  now,
  installedMark,
  mobileDevice,
  mobileLayout,
}: {
  state: DesktopPromoState;
  now: number;
  installedMark: boolean;
  mobileDevice: boolean;
  mobileLayout: boolean;
}) => {
  if (mobileDevice || mobileLayout || installedMark) return false;
  if (state.rounds >= DESKTOP_PROMO_MAX_ROUNDS) return false;
  if (state.lastClosedAt === null) return true;

  return now - state.lastClosedAt >= DESKTOP_PROMO_INTERVAL_MS;
};

const toCount = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;

const toTime = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : null;

export const parseDesktopPromoState = (
  raw: string | null,
): DesktopPromoState => {
  if (!raw) return EMPTY_STATE;

  try {
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return EMPTY_STATE;

    return {
      rounds: toCount(parsed.rounds),
      lastClosedAt: toTime(parsed.lastClosedAt),
    };
  } catch {
    return EMPTY_STATE;
  }
};

export const readDesktopPromoState = (): DesktopPromoState => {
  try {
    return parseDesktopPromoState(
      window.localStorage.getItem(KEY_DESKTOP_PROMO),
    );
  } catch {
    return EMPTY_STATE;
  }
};

export const closeDesktopPromoRound = (now: number): DesktopPromoState => {
  const current = readDesktopPromoState();
  const next = { rounds: current.rounds + 1, lastClosedAt: now };

  try {
    window.localStorage.setItem(KEY_DESKTOP_PROMO, JSON.stringify(next));
  } catch {}

  return next;
};
