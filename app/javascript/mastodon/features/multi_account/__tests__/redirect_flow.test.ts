import { MultiAccountConsumeError } from 'mastodon/api/multi_accounts';

import {
  PENDING_ADD_KEY,
  PENDING_ADD_TTL_MS,
  clearPendingAdd,
  readPendingAdd,
  savePendingAdd,
} from '../pending_add';
import {
  REDIRECT_MINT_FAILED,
  REDIRECT_STORAGE_UNAVAILABLE,
  resumePendingAdd,
  startRedirectAdd,
} from '../redirect_flow';

const ENTRY = {
  authorize_url: '/oauth/authorize?state=s1&prompt=login',
  state: 's1',
  nonce: 'n1',
};

const CONSUMED = {
  token: 'new-token',
  account: {
    id: '2',
    acct: 'second',
    username: 'second',
    display_name: 'Second',
    avatar: '/a.png',
    avatar_static: '/a.png',
  },
};

const storedMarker = () =>
  JSON.parse(window.localStorage.getItem(PENDING_ADD_KEY) ?? 'null') as Record<
    string,
    unknown
  > | null;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('pending add marker', () => {
  it('round-trips a fresh marker', () => {
    savePendingAdd({
      state: 's',
      nonce: 'n',
      mode: 'redirect',
      originAccountId: '1',
    });

    expect(readPendingAdd()).toMatchObject({
      state: 's',
      nonce: 'n',
      mode: 'redirect',
      originAccountId: '1',
    });
  });

  it('drops a marker older than the server state TTL', () => {
    vi.useFakeTimers();
    savePendingAdd({
      state: 's',
      nonce: 'n',
      mode: 'redirect',
      originAccountId: '1',
    });

    vi.advanceTimersByTime(PENDING_ADD_TTL_MS + 1000);

    expect(readPendingAdd()).toBeNull();
    expect(window.localStorage.getItem(PENDING_ADD_KEY)).toBeNull();
  });

  it('drops a malformed marker', () => {
    window.localStorage.setItem(PENDING_ADD_KEY, '{"state":"s"}');

    expect(readPendingAdd()).toBeNull();
    expect(window.localStorage.getItem(PENDING_ADD_KEY)).toBeNull();
  });

  it('only clears the marker of the given flow', () => {
    savePendingAdd({
      state: 'mine',
      nonce: 'n',
      mode: 'popup',
      originAccountId: '1',
    });

    clearPendingAdd('someone-else');
    expect(readPendingAdd()?.state).toBe('mine');

    clearPendingAdd('mine');
    expect(readPendingAdd()).toBeNull();
  });
});

describe('startRedirectAdd', () => {
  it('mints the current account token, saves the marker and only then leaves', async () => {
    const order: string[] = [];
    const navigate = vi.fn(() => order.push('navigate'));

    await startRedirectAdd({
      currentAccountId: '1',
      mintCurrentAccountToken: () => {
        order.push('mint');
        return Promise.resolve(true);
      },
      fetchEntry: () => {
        order.push('entry');
        return Promise.resolve(ENTRY);
      },
      navigate,
    });

    expect(order).toEqual(['mint', 'entry', 'navigate']);
    expect(navigate).toHaveBeenCalledWith(ENTRY.authorize_url);
    expect(storedMarker()).toMatchObject({
      state: 's1',
      nonce: 'n1',
      mode: 'redirect',
      originAccountId: '1',
    });
  });

  it('stays put when the current account token could not be stored', async () => {
    const navigate = vi.fn();
    const fetchEntry = vi.fn(() => Promise.resolve(ENTRY));

    await expect(
      startRedirectAdd({
        currentAccountId: '1',
        mintCurrentAccountToken: () => Promise.resolve(false),
        fetchEntry,
        navigate,
      }),
    ).rejects.toThrow(REDIRECT_MINT_FAILED);

    expect(fetchEntry).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(storedMarker()).toBeNull();
  });

  it('stays put when the marker cannot be stored', async () => {
    const navigate = vi.fn();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });

    await expect(
      startRedirectAdd({
        currentAccountId: '1',
        mintCurrentAccountToken: () => Promise.resolve(true),
        fetchEntry: () => Promise.resolve(ENTRY),
        navigate,
      }),
    ).rejects.toThrow(REDIRECT_STORAGE_UNAVAILABLE);

    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('resumePendingAdd', () => {
  const save = (mode: 'popup' | 'redirect') => {
    savePendingAdd({ state: 's1', nonce: 'n1', mode, originAccountId: '1' });
  };

  it('does nothing without a marker', async () => {
    const consume = vi.fn();

    await expect(
      resumePendingAdd({ sessionAccountId: '2', consume, register: vi.fn() }),
    ).resolves.toEqual({ status: 'none' });
    expect(consume).not.toHaveBeenCalled();
  });

  it('leaves the marker alone while signed out', async () => {
    save('redirect');
    const consume = vi.fn();

    await resumePendingAdd({
      sessionAccountId: null,
      consume,
      register: vi.fn(),
    });

    expect(consume).not.toHaveBeenCalled();
    expect(storedMarker()).not.toBeNull();
  });

  it('consumes without a code, stores the new account and clears the marker', async () => {
    save('redirect');
    const consume = vi.fn(() => Promise.resolve(CONSUMED));
    const register = vi.fn(() => Promise.resolve());

    const result = await resumePendingAdd({
      sessionAccountId: '2',
      consume,
      register,
    });

    expect(consume).toHaveBeenCalledWith({ state: 's1', nonce: 'n1' });
    expect(register).toHaveBeenCalledWith(CONSUMED);
    expect(result).toEqual({
      status: 'added',
      mode: 'redirect',
      accountId: '2',
    });
    expect(storedMarker()).toBeNull();
  });

  it('reports a failure and does not retry it on the next boot', async () => {
    save('redirect');
    const consume = vi.fn(() =>
      Promise.reject(
        new MultiAccountConsumeError(
          '연결할 수 있는 계정은 최대 5개입니다.',
          422,
          null,
        ),
      ),
    );

    const result = await resumePendingAdd({
      sessionAccountId: '2',
      consume,
      register: vi.fn(),
    });

    expect(result).toEqual({
      status: 'failed',
      mode: 'redirect',
      message: '연결할 수 있는 계정은 최대 5개입니다.',
    });
    expect(storedMarker()).toBeNull();
  });

  it('keeps a popup marker, with its original time, while the callback is pending', async () => {
    save('popup');
    const startedAt = storedMarker()?.startedAt;
    const consume = vi.fn(() =>
      Promise.reject(
        new MultiAccountConsumeError(
          'pending',
          409,
          'multi_account_callback_pending',
        ),
      ),
    );

    const result = await resumePendingAdd({
      sessionAccountId: '1',
      consume,
      register: vi.fn(),
    });

    expect(result).toEqual({ status: 'pending' });
    expect(storedMarker()).toMatchObject({ state: 's1', startedAt });
  });

  it('drops a same-window marker whose callback never came', async () => {
    save('redirect');
    const consume = vi.fn(() =>
      Promise.reject(
        new MultiAccountConsumeError(
          'pending',
          409,
          'multi_account_callback_pending',
        ),
      ),
    );

    await resumePendingAdd({
      sessionAccountId: '1',
      consume,
      register: vi.fn(),
    });

    expect(storedMarker()).toBeNull();
  });
});
