import { act, renderHook, waitFor } from '@testing-library/react';

import {
  UNREAD_CACHE_TTL,
  dropUnreadCount,
  fetchUnreadCount,
  formatUnreadCount,
  resetUnreadCountCache,
  useUnreadCounts,
} from '../unread_badges';

const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  apiFactory: vi.fn(),
  loadEncryptedToken: vi.fn(),
  decryptToken: vi.fn(),
  deleteEncryptedToken: vi.fn(),
}));

vi.mock('mastodon/api', () => ({
  default: mocks.apiFactory,
}));

vi.mock('mastodon/utils/multi_account_db', () => ({
  loadEncryptedToken: mocks.loadEncryptedToken,
  deleteEncryptedToken: mocks.deleteEncryptedToken,
}));

vi.mock('mastodon/utils/multi_account_crypto', () => ({
  decryptToken: mocks.decryptToken,
}));

const UNREAD_PATH = '/api/v2/notifications/unread_count';

const jsonResponse = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

const lastRequest = () => {
  const call = mocks.fetch.mock.calls.at(-1) as [string, RequestInit];
  return { url: call[0], init: call[1] };
};

describe('unread badges', () => {
  beforeEach(() => {
    resetUnreadCountCache();
    vi.stubGlobal('fetch', mocks.fetch);
    mocks.fetch.mockReset();
    mocks.apiFactory.mockReset();
    mocks.loadEncryptedToken.mockReset();
    mocks.decryptToken.mockReset();
    mocks.deleteEncryptedToken.mockReset();
    mocks.loadEncryptedToken.mockResolvedValue({ iv: 'i', cipherText: 'c' });
    mocks.decryptToken.mockResolvedValue('stored-token');
    mocks.fetch.mockResolvedValue(jsonResponse({ count: 4 }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks with that account token only, same origin, without cookies', async () => {
    await expect(fetchUnreadCount('2')).resolves.toBe(4);

    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    const { url, init } = lastRequest();
    expect(url.startsWith(`${UNREAD_PATH}?`)).toBe(true);
    expect(url).toContain('grouped_types%5B%5D=favourite');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer stored-token',
    );
    expect(init.credentials).toBe('omit');
    expect(init.redirect).toBe('error');
    expect(mocks.apiFactory).not.toHaveBeenCalled();
  });

  it('reuses the cached count within the TTL and asks again after it', async () => {
    const now = Date.now();
    await fetchUnreadCount('2', now);
    await fetchUnreadCount('2', now + UNREAD_CACHE_TTL - 1);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);

    await fetchUnreadCount('2', now + UNREAD_CACHE_TTL + 1);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });

  it('does not ask twice for the same account at once', async () => {
    await Promise.all([fetchUnreadCount('2'), fetchUnreadCount('2')]);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('draws no badge and keeps the token when the request fails', async () => {
    mocks.fetch.mockResolvedValue(jsonResponse({ error: 'x' }, 401));

    await expect(fetchUnreadCount('2')).resolves.toBeNull();
    expect(mocks.loadEncryptedToken).toHaveBeenCalledTimes(1);
    expect(mocks.deleteEncryptedToken).not.toHaveBeenCalled();
  });

  it('remembers a failure for the TTL instead of asking on every drawer open', async () => {
    mocks.fetch.mockResolvedValue(jsonResponse({}, 401));
    const now = Date.now();

    await fetchUnreadCount('2', now);
    await fetchUnreadCount('2', now + 1000);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);

    await fetchUnreadCount('2', now + UNREAD_CACHE_TTL + 1);
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });

  it('returns null on a network error', async () => {
    mocks.fetch.mockRejectedValue(new TypeError('offline'));
    await expect(fetchUnreadCount('2')).resolves.toBeNull();
  });

  it('returns null when no token is stored or it cannot be decrypted', async () => {
    mocks.loadEncryptedToken.mockResolvedValueOnce(null);
    await expect(fetchUnreadCount('2')).resolves.toBeNull();

    mocks.decryptToken.mockRejectedValueOnce(new Error('bad key'));
    await expect(fetchUnreadCount('3')).resolves.toBeNull();

    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('ignores a malformed count', async () => {
    mocks.fetch.mockResolvedValue(jsonResponse({ count: 'many' }));
    await expect(fetchUnreadCount('2')).resolves.toBeNull();
  });

  it('forgets a dropped account', async () => {
    await fetchUnreadCount('2');
    dropUnreadCount('2');
    await fetchUnreadCount('2');
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });

  it('caps the label at 99+ (or a smaller cap)', () => {
    expect(formatUnreadCount(7)).toBe('7');
    expect(formatUnreadCount(99)).toBe('99');
    expect(formatUnreadCount(100)).toBe('99+');
    expect(formatUnreadCount(9, 9)).toBe('9');
    expect(formatUnreadCount(10, 9)).toBe('9+');
  });
});

describe('useUnreadCounts', () => {
  beforeEach(() => {
    resetUnreadCountCache();
    vi.stubGlobal('fetch', mocks.fetch);
    mocks.fetch.mockReset();
    mocks.loadEncryptedToken.mockResolvedValue({ iv: 'i', cipherText: 'c' });
    mocks.decryptToken.mockResolvedValue('stored-token');
    mocks.fetch.mockResolvedValue(jsonResponse({ count: 3 }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks nothing while inactive and asks once it becomes active', async () => {
    const { result, rerender } = renderHook(
      ({ active }: { active: boolean }) => useUnreadCounts(['2', '3'], active),
      { initialProps: { active: false } },
    );

    expect(mocks.fetch).not.toHaveBeenCalled();

    rerender({ active: true });

    await waitFor(() => {
      expect(result.current).toEqual({ '2': 3, '3': 3 });
    });
    expect(mocks.fetch).toHaveBeenCalledTimes(2);

    rerender({ active: false });
    rerender({ active: true });
    await act(() => Promise.resolve());
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
  });
});
