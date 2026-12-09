import api from 'mastodon/api';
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
        error?.message ||
          '계정 추가 중 오류가 발생했습니다. 네트워크 연결을 확인해주세요.',
        null,
        null,
      );
    }

    throw new MultiAccountConsumeError(
      serverMessage || fallbackConsumeMessage(status, error?.config?.url),
      status,
      code,
    );
  }
};

const fallbackConsumeMessage = (
  status: number | null,
  url: string | undefined,
): string => {
  switch (status) {
    case 401:
      return '인증에 실패했습니다. 다시 시도해주세요.';
    case 400:
      return '잘못된 요청입니다.';
    case 404:
      return `API 엔드포인트를 찾을 수 없습니다. (${url})`;
    case 422:
      return '요청을 처리할 수 없습니다.';
    default:
      return `서버 오류가 발생했습니다 (${status})`;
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
