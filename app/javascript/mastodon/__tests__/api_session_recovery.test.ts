import type { InternalAxiosRequestConfig } from 'axios';
import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../initial_state', () => ({
  getAccessToken: () => 'page-session-token',
}));

const rejectWith401 = (config: InternalAxiosRequestConfig) =>
  Promise.reject(
    new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, null, {
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config,
      data: {},
    }),
  );

const loadApi = async () => {
  vi.resetModules();
  return import('../api');
};

const requestWithDeadSessionToken = async (
  api: Awaited<ReturnType<typeof loadApi>>['default'],
) => {
  await api()
    .get('/api/v1/timelines/home', { adapter: rejectWith401 })
    .catch(() => undefined);
};

const signOutCalls = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.filter(([url]) => url === '/auth/sign_out');

const LINKS_URL = '/api/v1/multi_accounts/links';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('zombie-session recovery during the add-account popup', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let cookieSessionAlive: boolean;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    cookieSessionAlive = false;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock = vi.fn((url: string) =>
      url === LINKS_URL
        ? Promise.resolve({ ok: cookieSessionAlive })
        : new Promise(() => undefined),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('signs out on a 401 for the page session token by default', async () => {
    const { default: api } = await loadApi();

    await requestWithDeadSessionToken(api);
    await flush();

    expect(signOutCalls(fetchMock)).toHaveLength(1);
  });

  it('asks about the cookie session without the page bearer token', async () => {
    const { default: api } = await loadApi();

    await requestWithDeadSessionToken(api);
    await flush();

    const [, init] = fetchMock.mock.calls.find(
      ([url]) => url === LINKS_URL,
    ) as [string, RequestInit];

    expect(init.credentials).toBe('same-origin');
    expect(init.headers).not.toHaveProperty('Authorization');
  });

  it('does not sign out while another tab is adding an account', async () => {
    localStorage.setItem(
      'MA_PENDING_ADD',
      JSON.stringify({
        state: 's',
        nonce: 'n',
        mode: 'popup',
        startedAt: Date.now(),
        originAccountId: null,
      }),
    );
    const { default: api } = await loadApi();

    await requestWithDeadSessionToken(api);
    await flush();

    expect(signOutCalls(fetchMock)).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reloads instead of signing out when the cookie session is still alive', async () => {
    cookieSessionAlive = true;
    const { default: api } = await loadApi();

    await requestWithDeadSessionToken(api);
    await flush();

    expect(
      sessionStorage.getItem('mastodon_session_recovery_reload'),
    ).not.toBeNull();
    expect(signOutCalls(fetchMock)).toHaveLength(0);
  });

  it('signs out when the reload did not fix a zombie session', async () => {
    cookieSessionAlive = true;
    sessionStorage.setItem(
      'mastodon_session_recovery_reload',
      String(Date.now()),
    );
    const { default: api } = await loadApi();

    await requestWithDeadSessionToken(api);
    await flush();

    expect(signOutCalls(fetchMock)).toHaveLength(1);
  });

  it('does not sign out while the popup has suspended recovery', async () => {
    const { default: api, suspendSessionRecovery } = await loadApi();

    const release = suspendSessionRecovery();
    await requestWithDeadSessionToken(api);

    expect(signOutCalls(fetchMock)).toHaveLength(0);

    release();
  });

  it('recovers again once every suspension is released', async () => {
    const { default: api, suspendSessionRecovery } = await loadApi();

    const releaseFirst = suspendSessionRecovery();
    const releaseSecond = suspendSessionRecovery();

    releaseFirst();
    releaseFirst();
    await requestWithDeadSessionToken(api);
    expect(signOutCalls(fetchMock)).toHaveLength(0);

    releaseSecond();
    await requestWithDeadSessionToken(api);
    await flush();
    expect(signOutCalls(fetchMock)).toHaveLength(1);
  });
});
