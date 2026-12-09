import type { PendingAdd } from './pending_add';
import { clearPendingAdd, readPendingAdd, savePendingAdd } from './pending_add';

interface AuthorizeEntry {
  authorize_url: string;
  state: string;
  nonce: string;
}

export const REDIRECT_MINT_FAILED = 'MULTI_ACCOUNT_REDIRECT_MINT_FAILED';
export const REDIRECT_STORAGE_UNAVAILABLE =
  'MULTI_ACCOUNT_REDIRECT_STORAGE_UNAVAILABLE';

export const navigateTo = (url: string): void => {
  window.location.assign(url);
};

export interface StartRedirectAddDeps {
  currentAccountId: string | null;
  mintCurrentAccountToken: () => Promise<boolean>;
  fetchEntry: () => Promise<AuthorizeEntry>;
  navigate: (url: string) => void;
}

export const startRedirectAdd = async ({
  currentAccountId,
  mintCurrentAccountToken,
  fetchEntry,
  navigate,
}: StartRedirectAddDeps): Promise<void> => {
  if (!currentAccountId || !(await mintCurrentAccountToken())) {
    throw new Error(REDIRECT_MINT_FAILED);
  }

  const entry = await fetchEntry();

  if (
    !savePendingAdd({
      state: entry.state,
      nonce: entry.nonce,
      mode: 'redirect',
      originAccountId: currentAccountId,
    })
  ) {
    throw new Error(REDIRECT_STORAGE_UNAVAILABLE);
  }

  navigate(entry.authorize_url);
};

export interface ConsumedAccount {
  token: string;
  account: {
    id: string;
    acct: string;
    username: string;
    display_name: string;
    avatar: string;
    avatar_static: string;
  };
}

export interface ResumePendingAddDeps {
  sessionAccountId: string | null;
  consume: (payload: {
    state: string;
    nonce: string;
  }) => Promise<ConsumedAccount>;
  register: (consumed: ConsumedAccount) => Promise<void>;
}

export type ResumeResult =
  | { status: 'none' }
  | { status: 'pending' }
  | { status: 'added'; mode: PendingAdd['mode']; accountId: string }
  | { status: 'failed'; mode: PendingAdd['mode']; message: string };

const isCallbackPending = (error: unknown): boolean =>
  (error as { status?: number | null } | null)?.status === 409;

export const resumePendingAdd = async ({
  sessionAccountId,
  consume,
  register,
}: ResumePendingAddDeps): Promise<ResumeResult> => {
  const pending = readPendingAdd();

  if (!pending || !sessionAccountId) return { status: 'none' };

  clearPendingAdd(pending.state);

  try {
    const consumed = await consume({
      state: pending.state,
      nonce: pending.nonce,
    });
    await register(consumed);

    return {
      status: 'added',
      mode: pending.mode,
      accountId: consumed.account.id,
    };
  } catch (error) {
    if (isCallbackPending(error)) {
      if (pending.mode === 'popup') savePendingAdd(pending);

      return { status: 'pending' };
    }

    return {
      status: 'failed',
      mode: pending.mode,
      message: error instanceof Error ? error.message : String(error),
    };
  }
};
