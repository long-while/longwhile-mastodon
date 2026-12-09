import type { InternalAxiosRequestConfig } from 'axios';
import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../initial_state', () => ({
  getAccessToken: () => 'page-session-token',
}));

const respondWith =
  (status: number, contentType: string, data: unknown) =>
  (config: InternalAxiosRequestConfig) =>
    Promise.reject(
      new AxiosError('failed', 'ERR_BAD_RESPONSE', config, null, {
        status,
        statusText: String(status),
        headers: { 'content-type': contentType },
        config,
        data,
      }),
    );

const ok = (config: InternalAxiosRequestConfig) =>
  Promise.resolve({
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
    data: {},
  });

const MAINTENANCE_HTML = '<!doctype html><title>서버 점검 중</title>';

const load = async () => {
  vi.resetModules();
  const api = await import('../api');
  const availability = await import('../utils/server_availability');
  return { api: api.default, ...availability };
};

describe('maintenance banner state from API responses', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    fetchMock = vi.fn(() => Promise.resolve({ ok: false }));
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows on a 502 maintenance page and hides on the next good response', async () => {
    const { api, isServerUnavailable } = await load();

    await api()
      .get('/api/v1/timelines/home', {
        adapter: respondWith(502, 'text/html', MAINTENANCE_HTML),
      })
      .catch(() => undefined);
    expect(isServerUnavailable()).toBe(true);

    await api().get('/api/v1/timelines/home', { adapter: ok });
    expect(isServerUnavailable()).toBe(false);
  });

  it('ignores a JSON 503 and other errors', async () => {
    const { api, isServerUnavailable } = await load();

    await api()
      .get('/x', {
        adapter: respondWith(503, 'application/json', { error: 'x' }),
      })
      .catch(() => undefined);
    await api()
      .get('/x', { adapter: respondWith(500, 'text/html', MAINTENANCE_HTML) })
      .catch(() => undefined);

    expect(isServerUnavailable()).toBe(false);
  });

  it('does not start the zombie-session sign-out', async () => {
    const { api } = await load();

    await api()
      .get('/api/v1/timelines/home', {
        adapter: respondWith(504, 'text/html', MAINTENANCE_HTML),
      })
      .catch(() => undefined);

    expect(
      fetchMock.mock.calls.filter(([url]) => url === '/auth/sign_out'),
    ).toHaveLength(0);
  });

  it('probes /health until the server answers, then hides', async () => {
    const { markServerUnavailable, isServerUnavailable, PROBE_INTERVAL_MS } =
      await load();

    markServerUnavailable();
    await vi.advanceTimersByTimeAsync(PROBE_INTERVAL_MS);
    expect(fetchMock).toHaveBeenCalledWith('/health', expect.anything());
    expect(isServerUnavailable()).toBe(true);

    fetchMock.mockImplementation(() => Promise.resolve({ ok: true }));
    await vi.advanceTimersByTimeAsync(PROBE_INTERVAL_MS);
    expect(isServerUnavailable()).toBe(false);

    const calls = fetchMock.mock.calls.length;
    await vi.advanceTimersByTimeAsync(PROBE_INTERVAL_MS * 3);
    expect(fetchMock.mock.calls).toHaveLength(calls);
  });
});
