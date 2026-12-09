import {
  AUTO_RELOAD_AFTER_HIDDEN_MS,
  CHECK_THROTTLE_MS,
  decideUpdate,
  documentHasTypedText,
  getAvailableUpdate,
  hasUnsavedWork,
  installAppUpdateCheck,
  readReloadedFor,
  reloadForUpdate,
  reloadNow,
  resetAppUpdateForTests,
  showUpdateNotice,
} from '../app_update';
import type { UnsavedWorkSnapshot, UpdateInput } from '../app_update';

const input = (overrides: Partial<UpdateInput>): UpdateInput => ({
  currentBuild: 'aaaa',
  serverBuild: 'bbbb',
  hiddenForMs: 0,
  hasUnsavedWork: false,
  reloadedFor: null,
  notifiedFor: null,
  ...overrides,
});

describe('decideUpdate', () => {
  it('does nothing when the build is unchanged or unknown', () => {
    expect(decideUpdate(input({ serverBuild: 'aaaa' }))).toBe('none');
    expect(decideUpdate(input({ serverBuild: null }))).toBe('none');
    expect(decideUpdate(input({ currentBuild: null }))).toBe('none');
  });

  it('only shows the notice while the app is in use', () => {
    expect(decideUpdate(input({}))).toBe('notify');
    expect(
      decideUpdate(input({ hiddenForMs: AUTO_RELOAD_AFTER_HIDDEN_MS - 1 })),
    ).toBe('notify');
  });

  it('reloads quietly after 30 minutes in the background with nothing typed', () => {
    expect(
      decideUpdate(input({ hiddenForMs: AUTO_RELOAD_AFTER_HIDDEN_MS })),
    ).toBe('reload');
  });

  it('never reloads automatically over unsaved work', () => {
    expect(
      decideUpdate(
        input({
          hiddenForMs: AUTO_RELOAD_AFTER_HIDDEN_MS * 4,
          hasUnsavedWork: true,
        }),
      ),
    ).toBe('notify');
  });

  it('shows the notice once per build', () => {
    expect(decideUpdate(input({ notifiedFor: 'bbbb' }))).toBe('none');
    expect(decideUpdate(input({ notifiedFor: 'old' }))).toBe('notify');
  });

  it('stops after one reload for the same build (no reload loop)', () => {
    const afterReload = input({
      reloadedFor: 'bbbb',
      hiddenForMs: AUTO_RELOAD_AFTER_HIDDEN_MS * 2,
    });

    expect(decideUpdate(afterReload)).toBe('none');
  });

  it('allows one reload for the next build', () => {
    expect(
      decideUpdate(
        input({
          serverBuild: 'cccc',
          reloadedFor: 'bbbb',
          hiddenForMs: AUTO_RELOAD_AFTER_HIDDEN_MS,
        }),
      ),
    ).toBe('reload');
  });
});

describe('hasUnsavedWork', () => {
  const empty: UnsavedWorkSnapshot = {
    composeText: '',
    composeSpoilerText: '',
    composeMediaCount: 0,
    composeHasPoll: false,
    composeBusy: false,
    modalOpen: false,
    dmDraftCount: 0,
    editableFieldHasText: false,
  };

  it('is false for a blank screen and whitespace', () => {
    expect(hasUnsavedWork(empty)).toBe(false);
    expect(hasUnsavedWork({ ...empty, composeText: '  \n' })).toBe(false);
  });

  it.each([
    ['composeText', 'hello'],
    ['composeSpoilerText', 'cw'],
    ['composeMediaCount', 1],
    ['composeHasPoll', true],
    ['composeBusy', true],
    ['modalOpen', true],
    ['dmDraftCount', 1],
    ['editableFieldHasText', true],
  ] as const)('is true when %s is set', (key, value) => {
    expect(hasUnsavedWork({ ...empty, [key]: value })).toBe(true);
  });
});

describe('documentHasTypedText', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('finds text in a textarea (DM composer, report form…)', () => {
    document.body.innerHTML = '<textarea></textarea><textarea></textarea>';
    expect(documentHasTypedText(document)).toBe(false);

    const second = document.querySelectorAll('textarea').item(1);
    second.value = '쓰던 말';
    expect(documentHasTypedText(document)).toBe(true);
  });

  it('finds text in a contenteditable field', () => {
    document.body.innerHTML = '<div contenteditable="true">  </div>';
    expect(documentHasTypedText(document)).toBe(false);

    document.body.innerHTML = '<div contenteditable="true">draft</div>';
    expect(documentHasTypedText(document)).toBe(true);
  });
});

describe('reloadForUpdate', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('records the build before reloading', () => {
    const reload = vi.fn();

    expect(reloadForUpdate('bbbb', reload)).toBe(true);
    expect(readReloadedFor()).toBe('bbbb');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('refuses to reload automatically when the record cannot be kept', () => {
    const reload = vi.fn();
    const setItem = vi
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

    expect(reloadForUpdate('bbbb', reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();

    expect(reloadForUpdate('bbbb', reload, { force: true })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);

    setItem.mockRestore();
  });
});

describe('reloadNow', () => {
  beforeEach(() => {
    sessionStorage.clear();
    resetAppUpdateForTests();
  });

  it('marks the announced build so the next page does not nag again', () => {
    const reload = vi.fn();
    showUpdateNotice('bbbb');

    reloadNow(reload);

    expect(reload).toHaveBeenCalled();
    expect(readReloadedFor()).toBe('bbbb');
  });
});

describe('installAppUpdateCheck', () => {
  let now = 0;
  let hidden = false;

  const setHidden = (value: boolean) => {
    hidden = value;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    resetAppUpdateForTests();
    sessionStorage.clear();
    now = 1_000_000;
    hidden = false;
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => hidden,
    });
  });

  const install = (
    serverBuild: string,
    unsaved = false,
  ): { reload: ReturnType<typeof vi.fn>; fetch: ReturnType<typeof vi.fn> } => {
    const reload = vi.fn();
    const fetch = vi.fn(() => Promise.resolve(serverBuild));

    installAppUpdateCheck({
      currentBuild: 'aaaa',
      fetchServerBuild: fetch,
      collectUnsavedWork: () => unsaved,
      reload,
      now: () => now,
    });

    return { reload, fetch };
  };

  it('reloads once when coming back after 30 minutes with a new build', async () => {
    const { reload } = install('bbbb');

    setHidden(true);
    now += AUTO_RELOAD_AFTER_HIDDEN_MS;
    setHidden(false);
    await flush();

    expect(reload).toHaveBeenCalledTimes(1);
    expect(getAvailableUpdate()).toBeNull();
  });

  it('only shows the notice when there is unsaved work', async () => {
    const { reload } = install('bbbb', true);

    setHidden(true);
    now += AUTO_RELOAD_AFTER_HIDDEN_MS;
    setHidden(false);
    await flush();

    expect(reload).not.toHaveBeenCalled();
    expect(getAvailableUpdate()).toBe('bbbb');
  });

  it('throttles checks on quick tab switches', async () => {
    const { fetch } = install('aaaa');

    setHidden(true);
    now += CHECK_THROTTLE_MS;
    setHidden(false);
    await flush();
    expect(fetch).toHaveBeenCalledTimes(1);

    setHidden(true);
    now += 1000;
    setHidden(false);
    await flush();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not reload again after a reload for the same build already happened', async () => {
    sessionStorage.setItem('lw:app-update:reloaded-for', 'bbbb');
    const { reload } = install('bbbb');

    setHidden(true);
    now += AUTO_RELOAD_AFTER_HIDDEN_MS * 2;
    setHidden(false);
    await flush();

    expect(reload).not.toHaveBeenCalled();
    expect(getAvailableUpdate()).toBeNull();
  });

  it('does nothing without a build marker on the page (dev server)', async () => {
    const fetch = vi.fn(() => Promise.resolve('bbbb'));

    installAppUpdateCheck({
      currentBuild: null,
      fetchServerBuild: fetch,
      collectUnsavedWork: () => false,
      reload: vi.fn(),
      now: () => now,
    });

    setHidden(true);
    now += AUTO_RELOAD_AFTER_HIDDEN_MS;
    setHidden(false);
    await flush();

    expect(fetch).not.toHaveBeenCalled();
  });
});
