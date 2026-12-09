import { getAvailableUpdate, resetAppUpdateForTests } from '../app_update';
import {
  CHUNK_NOTICE_BUILD,
  RETRY_WINDOW_MS,
  handleChunkLoadError,
  installChunkRecovery,
  resetChunkRecoveryForTests,
} from '../chunk_recovery';

const preloadError = () => new Event('vite:preloadError', { cancelable: true });

describe('chunk load recovery', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    resetChunkRecoveryForTests();
    resetAppUpdateForTests();
  });

  it('reloads once to pick up the new bundle and hides the error screen', () => {
    const reload = vi.fn();
    const event = preloadError();

    handleChunkLoadError(event, {
      collectUnsavedWork: () => false,
      reload,
      now: () => 1_000,
    });

    expect(reload).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('does not reload again when the chunk is still missing right after reloading', () => {
    const reload = vi.fn();
    const options = { collectUnsavedWork: () => false, reload };

    handleChunkLoadError(preloadError(), { ...options, now: () => 1_000 });
    const second = preloadError();
    handleChunkLoadError(second, {
      ...options,
      now: () => 1_000 + RETRY_WINDOW_MS - 1,
    });

    expect(reload).toHaveBeenCalledTimes(1);
    expect(second.defaultPrevented).toBe(false);
  });

  it('may reload again for a later deploy', () => {
    const reload = vi.fn();
    const options = { collectUnsavedWork: () => false, reload };

    handleChunkLoadError(preloadError(), { ...options, now: () => 1_000 });
    handleChunkLoadError(preloadError(), {
      ...options,
      now: () => 1_000 + RETRY_WINDOW_MS,
    });

    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('never reloads over unsaved work; it shows the update notice instead', () => {
    const reload = vi.fn();
    const event = preloadError();

    handleChunkLoadError(event, { collectUnsavedWork: () => true, reload });

    expect(reload).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(getAvailableUpdate()).toBe(CHUNK_NOTICE_BUILD);
  });

  it('does not reload when it cannot remember having reloaded', () => {
    const reload = vi.fn();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });

    handleChunkLoadError(preloadError(), {
      collectUnsavedWork: () => false,
      reload,
    });

    expect(reload).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it('does not reload while offline and leaves the error alone', () => {
    const reload = vi.fn();
    const event = preloadError();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    handleChunkLoadError(event, {
      collectUnsavedWork: () => false,
      reload,
    });

    expect(reload).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    vi.restoreAllMocks();
  });

  it('listens for Vite preload errors on window', () => {
    const reload = vi.fn();
    installChunkRecovery({ collectUnsavedWork: () => false, reload });

    window.dispatchEvent(preloadError());

    expect(reload).toHaveBeenCalledTimes(1);
  });
});
