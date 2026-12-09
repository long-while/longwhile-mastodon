import { beforeEach, describe, expect, it, vi } from 'vitest';

interface FakeDb {
  get: ReturnType<typeof vi.fn>;
  put: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  getAllKeys: ReturnType<typeof vi.fn>;
  clear: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
}

const token = { iv: 'iv', ciphertext: 'ct', salt: 'salt' };

const deadDb = (): FakeDb => {
  const fail = () =>
    Promise.reject(new DOMException('connection lost', 'UnknownError'));
  return {
    get: vi.fn(fail),
    put: vi.fn(fail),
    delete: vi.fn(fail),
    getAllKeys: vi.fn(fail),
    clear: vi.fn(fail),
    close: vi.fn(),
  };
};

const liveDb = (): FakeDb => ({
  get: vi.fn(() => Promise.resolve({ token })),
  put: vi.fn(() => Promise.resolve()),
  delete: vi.fn(() => Promise.resolve()),
  getAllKeys: vi.fn(() => Promise.resolve([])),
  clear: vi.fn(() => Promise.resolve()),
  close: vi.fn(),
});

const openDB = vi.fn();

vi.mock('idb', () => ({
  openDB: (...args: unknown[]) => openDB(...args) as unknown,
}));
vi.mock('mastodon/api', () => ({ currentAuthorizationToken: () => null }));

const loadModule = async () => {
  vi.resetModules();
  return import('../multi_account_db');
};

describe('multi-account IndexedDB connection', () => {
  beforeEach(() => {
    openDB.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('reopens a dropped connection once and still finds the stored token', async () => {
    const dead = deadDb();
    const live = liveDb();
    openDB.mockResolvedValueOnce(dead).mockResolvedValueOnce(live);
    const { loadEncryptedToken } = await loadModule();

    await expect(loadEncryptedToken('A')).resolves.toEqual(token);
    expect(dead.close).toHaveBeenCalled();
    expect(openDB).toHaveBeenCalledTimes(2);
  });

  it('does not drop the connection for an error that is not about the connection', async () => {
    const live = liveDb();
    live.get.mockRejectedValueOnce(new DOMException('bad key', 'DataError'));
    openDB.mockResolvedValue(live);
    const { loadEncryptedToken } = await loadModule();

    await expect(loadEncryptedToken('A')).resolves.toBeNull();
    expect(live.close).not.toHaveBeenCalled();
    expect(openDB).toHaveBeenCalledTimes(1);
  });

  it('keeps using the healthy connection afterwards', async () => {
    const live = liveDb();
    openDB.mockResolvedValue(live);
    const { loadEncryptedToken } = await loadModule();

    await loadEncryptedToken('A');
    await loadEncryptedToken('B');

    expect(openDB).toHaveBeenCalledTimes(1);
  });

  it('forgets a connection the browser reports as terminated', async () => {
    const live = liveDb();
    openDB.mockResolvedValue(live);
    const { loadEncryptedToken } = await loadModule();

    await loadEncryptedToken('A');
    const options = openDB.mock.calls[0]?.[2] as { terminated: () => void };
    options.terminated();
    await loadEncryptedToken('A');

    expect(openDB).toHaveBeenCalledTimes(2);
  });

  it('does not delete anything when reading keeps failing', async () => {
    const first = deadDb();
    const second = deadDb();
    openDB.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const { loadEncryptedToken } = await loadModule();

    await expect(loadEncryptedToken('A')).resolves.toBeNull();
    expect(first.delete).not.toHaveBeenCalled();
    expect(second.delete).not.toHaveBeenCalled();
    expect(second.clear).not.toHaveBeenCalled();
  });

  it('does not show an empty account list just because the connection dropped', async () => {
    const dead = deadDb();
    const live = liveDb();
    live.getAllKeys.mockResolvedValue(['A']);
    live.get.mockResolvedValue({
      token,
      entry: {
        id: 'A',
        acct: 'a',
        displayName: 'A',
        avatar: '',
        encryptedTokenRef: '',
        lastUsedAt: '',
      },
    });
    openDB.mockResolvedValueOnce(dead).mockResolvedValue(live);
    const { loadAllEntries } = await loadModule();

    await expect(loadAllEntries()).resolves.toHaveProperty('A');
  });
});
