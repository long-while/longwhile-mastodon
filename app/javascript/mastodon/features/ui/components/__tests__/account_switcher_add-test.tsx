import { IntlProvider } from 'react-intl';

import { fromJS } from 'immutable';
import { Provider } from 'react-redux';

import { act, fireEvent, render, screen } from '@testing-library/react';

import { AccountSwitcher } from '../account_switcher';

const http = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  suspendSessionRecovery: vi.fn(),
}));

vi.mock('mastodon/api', () => ({
  default: () => ({ get: http.get, post: http.post }),
  suspendSessionRecovery: http.suspendSessionRecovery,
}));

vi.mock('mastodon/utils/multi_account_db', () => ({
  clearAllAccounts: () => Promise.resolve(),
  loadAllEntries: () => Promise.resolve([]),
  loadEncryptedToken: () => Promise.resolve(null),
}));

vi.mock('mastodon/utils/log_out', () => ({ logOut: () => Promise.resolve() }));

const navigation = vi.hoisted(() => ({ navigateTo: vi.fn() }));

vi.mock(
  'mastodon/features/multi_account/redirect_flow',
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    navigateTo: navigation.navigateTo,
  }),
);

const REFRESH_TOKEN_URL = '/api/v1/multi_accounts/refresh_token';
const RESTORE_URL = '/multi_accounts/session/restore';
const ENTRY = { authorize_url: '/oauth/authorize?x', state: 's', nonce: 'n' };

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((_resolve) => {
    resolve = _resolve;
  });
  return { promise, resolve };
};

const state = fromJS({
  meta: { me: '1' },
  accounts: {},
  multiAccount: {},
}).setIn(['accounts', '1'], {
  id: '1',
  acct: 'me',
  username: 'me',
  display_name: 'Me',
});

const dispatched: { type?: string }[] = [];

const fakeStore = {
  getState: () => state,
  subscribe: () => () => undefined,
  dispatch: (action: unknown) => {
    if (typeof action === 'function') return Promise.resolve();
    dispatched.push(action as { type?: string });
    return action;
  },
};

const alerts = () => dispatched.filter((a) => a.type === 'alerts/show');

const fakePopup = () =>
  ({
    closed: false,
    close: vi.fn(function (this: { closed: boolean }) {
      this.closed = true;
    }),
    location: { href: 'about:blank' },
    document: document.implementation.createHTMLDocument(''),
  }) as unknown as Window & { close: ReturnType<typeof vi.fn> };

const renderTrigger = ({ openManage }: { openManage: () => void }) => (
  <button type='button' onClick={openManage}>
    manage
  </button>
);

const renderSwitcher = () => {
  render(
    <Provider store={fakeStore as never}>
      <IntlProvider locale='en'>
        <AccountSwitcher renderTrigger={renderTrigger} />
      </IntlProvider>
    </Provider>,
  );
  fireEvent.click(screen.getByText('manage'));
};

const clickAdd = () => {
  fireEvent.click(screen.getByText('Add an account'));
};

const waitUntilPreparing = () =>
  vi.waitFor(() => {
    expect(
      http.post.mock.calls.some(([url]) => url === REFRESH_TOKEN_URL),
    ).toBe(true);
  });

const settle = (fn: () => void) =>
  act(async () => {
    fn();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

const restoreCalls = () =>
  http.post.mock.calls.filter(([url]) => url === RESTORE_URL);

const nth = <T,>(items: T[], index: number): T => {
  const item = items[index];
  if (item === undefined) throw new Error(`no item at ${index}`);
  return item;
};

let mintResponses: {
  promise: Promise<unknown>;
  resolve: (v: unknown) => void;
}[];

beforeEach(() => {
  dispatched.length = 0;
  mintResponses = [];
  http.get.mockReset();
  http.post.mockReset();
  http.suspendSessionRecovery.mockReset();
  http.suspendSessionRecovery.mockImplementation(() => () => undefined);

  http.get.mockImplementation((url: string) =>
    Promise.resolve(url === '/multi_accounts/entry' ? { data: ENTRY } : {}),
  );
  http.post.mockImplementation((url: string) => {
    if (url !== REFRESH_TOKEN_URL) return Promise.resolve({});
    const response = deferred<unknown>();
    mintResponses.push(response);
    return response.promise;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('<AccountSwitcher /> adding an account', () => {
  it('opens the popup in the same tick as the tap (iOS Safari)', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(fakePopup());

    renderSwitcher();
    clickAdd();

    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]?.[0]).toBe('about:blank');

    await waitUntilPreparing();
    fireEvent.click(screen.getByText('Cancel'));
  });

  it('stops with a message when the popup is blocked', async () => {
    vi.spyOn(window, 'open').mockReturnValue(null);

    renderSwitcher();
    await settle(clickAdd);

    expect(http.post).not.toHaveBeenCalled();
    expect(alerts()).toHaveLength(1);
  });

  it('cancelling while preparing stays quiet and does not disturb the next attempt', async () => {
    const firstPopup = fakePopup();
    vi.spyOn(window, 'open')
      .mockReturnValueOnce(firstPopup)
      .mockReturnValueOnce(fakePopup());

    renderSwitcher();
    clickAdd();
    await waitUntilPreparing();
    fireEvent.click(screen.getByText('Cancel'));
    expect(firstPopup.close).toHaveBeenCalled();

    await settle(clickAdd);

    await settle(() => {
      nth(mintResponses, 0).resolve({ data: {} });
    });

    expect(alerts()).toHaveLength(0);
    expect(screen.getByText('Cancel')).toBeTruthy();
    expect(restoreCalls()).toHaveLength(0);
    expect(http.suspendSessionRecovery).not.toHaveBeenCalled();
  });

  it('does not log anyone out when the popup was closed while preparing', async () => {
    const popup = fakePopup();
    vi.spyOn(window, 'open').mockReturnValue(popup);

    renderSwitcher();
    clickAdd();
    await waitUntilPreparing();

    (popup as { closed: boolean }).closed = true;
    await settle(() => {
      nth(mintResponses, 0).resolve({ data: {} });
    });

    expect(popup.location.href).toBe('about:blank');
    expect(http.suspendSessionRecovery).not.toHaveBeenCalled();
    expect(restoreCalls()).toHaveLength(0);
    expect(screen.getByText('Add an account')).toBeTruthy();
  });
});

describe('<AccountSwitcher /> adding an account inside the installed app', () => {
  const setStandalone = (value: boolean | undefined) => {
    Object.defineProperty(navigator, 'standalone', {
      value,
      configurable: true,
    });
  };

  beforeEach(() => {
    window.localStorage.clear();
    navigation.navigateTo.mockReset();
    setStandalone(true);
  });

  afterEach(() => {
    setStandalone(undefined);
  });

  const marker = () =>
    JSON.parse(window.localStorage.getItem('MA_PENDING_ADD') ?? 'null') as {
      state?: string;
      nonce?: string;
      mode?: string;
    } | null;

  it('keeps a token for this account, then leaves for the login screen in the same window', async () => {
    const open = vi.spyOn(window, 'open');

    renderSwitcher();
    clickAdd();
    await waitUntilPreparing();

    expect(open).not.toHaveBeenCalled();
    expect(navigation.navigateTo).not.toHaveBeenCalled();

    await settle(() => {
      nth(mintResponses, 0).resolve({
        data: { token: 'mine', account: { id: '1', acct: 'me' } },
      });
    });

    await vi.waitFor(() => {
      expect(navigation.navigateTo).toHaveBeenCalledWith(ENTRY.authorize_url);
    });
    expect(http.get).toHaveBeenCalledWith(
      '/multi_accounts/entry',
      expect.objectContaining({
        params: { force_login: true, mode: 'redirect' },
      }),
    );
    expect(marker()).toMatchObject({
      state: 's',
      nonce: 'n',
      mode: 'redirect',
    });
    expect(http.suspendSessionRecovery).toHaveBeenCalledTimes(1);
    expect(alerts()).toHaveLength(0);
  });

  it('stays here with a message when the token for this account could not be kept', async () => {
    const release = vi.fn();
    http.suspendSessionRecovery.mockImplementation(() => release);

    renderSwitcher();
    clickAdd();
    await waitUntilPreparing();

    await settle(() => {
      nth(mintResponses, 0).resolve({ data: {} });
    });

    expect(navigation.navigateTo).not.toHaveBeenCalled();
    expect(marker()).toBeNull();
    expect(release).toHaveBeenCalled();
    expect(alerts()).toHaveLength(1);
    expect(screen.getByText('Add an account')).toBeTruthy();
  });
});

describe('<AccountSwitcher /> account sheet', () => {
  const entryOf = (id: string, name: string) => ({
    id,
    acct: name.toLowerCase(),
    displayName: name,
    avatar: '',
    encryptedTokenRef: '',
    lastUsedAt: '',
  });

  const sheetState = state.setIn(
    ['multiAccount', 'accounts'],
    fromJS({
      '1': entryOf('1', 'Me'),
      '2': entryOf('2', 'Alice'),
      '3': entryOf('3', 'Bob'),
    }),
  );

  const thunks: unknown[] = [];

  const sheetStore = {
    getState: () => sheetState,
    subscribe: () => () => undefined,
    dispatch: (action: unknown) => {
      if (typeof action === 'function') {
        thunks.push(action);
        return Promise.resolve();
      }
      dispatched.push(action as { type?: string });
      return action;
    },
  };

  const renderSheetSwitcher = (closeSheet = false) => {
    const ui = (close: boolean) => (
      <Provider store={sheetStore as never}>
        <IntlProvider locale='en'>
          <AccountSwitcher renderTrigger={renderTrigger} closeSheet={close} />
        </IntlProvider>
      </Provider>
    );
    const view = render(ui(closeSheet));
    fireEvent.click(screen.getByText('manage'));
    return {
      rerender: (close: boolean) => {
        view.rerender(ui(close));
      },
    };
  };

  const pressEscape = () => {
    fireEvent.keyDown(document, { key: 'Escape' });
  };

  beforeEach(() => {
    thunks.length = 0;
  });

  it('Escape closes the log-out confirmation first, then the sheet', async () => {
    renderSheetSwitcher();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'Log out & remove: Bob' }),
    );

    const confirm = screen.getByRole('alertdialog');
    await vi.waitFor(() => {
      expect(document.activeElement?.textContent).toBe('Cancel');
    });
    expect(confirm.contains(document.activeElement)).toBe(true);

    act(pressEscape);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('dialog')).toBeTruthy();

    act(pressEscape);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes the sheet when the drawer that opened it closes', () => {
    const { rerender } = renderSheetSwitcher();
    expect(screen.getByRole('dialog')).toBeTruthy();

    rerender(true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays locked after a switch went through, so a second tap cannot start another one', async () => {
    renderSheetSwitcher();

    await act(async () => {
      fireEvent.click(screen.getByText('Bob'));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(thunks).toHaveLength(1);

    await act(async () => {
      fireEvent.click(screen.getByText('Alice'));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(thunks).toHaveLength(1);
  });
});
