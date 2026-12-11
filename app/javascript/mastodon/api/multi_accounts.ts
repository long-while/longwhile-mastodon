import api from 'mastodon/api';
import { hasHangul } from 'mastodon/features/multi_account/add_error';
import { decryptToken } from 'mastodon/utils/multi_account_crypto';
import { loadEncryptedToken } from 'mastodon/utils/multi_account_db';

export { MULTI_ACCOUNT_REQUEST_TIMEOUT } from './multi_accounts_constants';
import { MULTI_ACCOUNT_REQUEST_TIMEOUT } from './multi_accounts_constants';

interface AuthorizeEntryResponse {
  authorize_url: string;
  state: string;
  nonce: string;
}

interface FetchAuthorizeEntryOptions {
  forceLogin?: boolean;
  mode?: 'popup' | 'redirect';
}

interface ConsumePayload {
  state: string;
  nonce: string;
  authorization_code?: string;
}

export class MultiAccountConsumeError extends Error {
  status: number | null;
  code: string | null;

  constructor(message: string, status: number | null, code: string | null) {
    super(message);
    this.name = 'MultiAccountConsumeError';
    this.status = status;
    this.code = code;
  }
}

export const CALLBACK_PENDING_CODE = 'multi_account_callback_pending';

interface ConsumeResponse {
  token: string;
  account: {
    id: string;
    acct: string;
    username: string;
    display_name: string;
    avatar: string;
    avatar_static: string;
  };
  scope: string;
  expires_at: string | null;
  state: string;
  nonce: string;
}

export const fetchAuthorizeEntry = async (
  options: FetchAuthorizeEntryOptions = {},
): Promise<AuthorizeEntryResponse> => {
  const { forceLogin, mode } = options;
  const response = await api().get<AuthorizeEntryResponse>(
    '/multi_accounts/entry',
    {
      params: {
        force_login: typeof forceLogin === 'boolean' ? forceLogin : undefined,
        mode,
      },
      timeout: MULTI_ACCOUNT_REQUEST_TIMEOUT,
    },
  );
  return response.data;
};

export const consumeAuthorizationCode = async (
  payload: ConsumePayload,
): Promise<ConsumeResponse> => {
  try {
    const url = '/api/v1/multi_accounts/consume';

    const response = await api(false).post<ConsumeResponse>(
      url,
      { payload },
      { timeout: MULTI_ACCOUNT_REQUEST_TIMEOUT },
    );
    return response.data;
  } catch (error: any) {
    console.error('consumeAuthorizationCode error:', {
      url: error?.config?.url,
      status: error?.response?.status,
      statusText: error?.response?.statusText,
      data: error?.response?.data,
      error: error,
    });

    const status: number | null = error?.response?.status ?? null;
    const code: string | null = error?.response?.data?.code ?? null;
    const serverMessage: string | undefined = error?.response?.data?.error;

    if (!error?.response) {
      throw new MultiAccountConsumeError(
        '계정을 추가하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.',
        null,
        null,
      );
    }

    throw new MultiAccountConsumeError(
      hasHangul(serverMessage) ? serverMessage : fallbackConsumeMessage(status),
      status,
      code,
    );
  }
};

const fallbackConsumeMessage = (status: number | null): string => {
  switch (status) {
    case 400:
    case 401:
    case 422:
      return "계정 추가 시간이 지났거나 이미 끝난 요청입니다. '계정 추가하기'를 다시 눌러 주세요.";
    case 429:
      return '요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요.';
    default:
      return '계정을 추가하지 못했습니다. 잠시 후 다시 시도해 주세요.';
  }
};

interface RestorePayload {
  state: string;
  nonce: string;
}

export const restoreMultiAccountSession = async (
  payload: RestorePayload,
): Promise<void> => {
  await api(false).post(
    '/multi_accounts/session/restore',
    { payload },
    {
      timeout: MULTI_ACCOUNT_REQUEST_TIMEOUT,
    },
  );
};

export interface RefreshSessionResponse {
  token: string;
  account: {
    id: string;
    acct: string;
    username: string;
    display_name: string;
    avatar: string;
    avatar_static: string;
  };
  scope: string;
  expires_at: string | null;
}

export type MintedSwitchToken = RefreshSessionResponse;

const loadPreviousToken = async (accountId: string) => {
  try {
    const encrypted = await loadEncryptedToken(accountId);
    return encrypted ? await decryptToken(encrypted) : null;
  } catch {
    return null;
  }
};

export const mintSwitchToken = async (
  expectedAccountId: string,
): Promise<MintedSwitchToken | null> => {
  const previousToken = await loadPreviousToken(expectedAccountId);
  const response = await api().post<MintedSwitchToken>(
    '/api/v1/multi_accounts/refresh_token',
    previousToken ? { previous_token: previousToken } : undefined,
    { timeout: MULTI_ACCOUNT_REQUEST_TIMEOUT },
  );

  const { token, account } = response.data;

  if (!token || !account.id) {
    console.error('[MultiAccount] refresh_token returned no usable token.');
    return null;
  }

  if (account.id !== expectedAccountId) {
    console.error(
      `[MultiAccount] refresh_token returned a token for ${account.id}, expected ${expectedAccountId}; discarding it.`,
    );
    return null;
  }

  return response.data;
};

export const refreshSession = async (refreshToken: string) => {
  return api(false).post<RefreshSessionResponse>(
    '/api/v1/multi_accounts/session/refresh',
    {
      refresh_token: refreshToken,
    },
    {
      headers: {
        Accept: 'application/json',
      },
      timeout: MULTI_ACCOUNT_REQUEST_TIMEOUT,
    },
  );
};

const REVOKE_TIMEOUT = 5000;

export const revokeRefreshToken = async (refreshToken: string) => {
  await api(false).delete('/api/v1/multi_accounts/refresh_token', {
    data: { refresh_token: refreshToken },
    timeout: REVOKE_TIMEOUT,
  });
};
