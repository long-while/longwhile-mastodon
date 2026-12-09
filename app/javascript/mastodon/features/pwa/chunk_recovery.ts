import { showUpdateNotice } from './app_update';

export const RETRY_WINDOW_MS = 60 * 1000;
export const CHUNK_NOTICE_BUILD = 'chunk-load-failed';

const KEY_CHUNK_RELOADED_AT = 'lw:app-update:chunk-reloaded-at';

interface ChunkRecoveryOptions {
  collectUnsavedWork: () => boolean;
  reload: () => void;
  now?: () => number;
}

const readReloadedAt = (): number | null => {
  try {
    const value = window.sessionStorage.getItem(KEY_CHUNK_RELOADED_AT);
    return value === null ? null : Number(value);
  } catch {
    return null;
  }
};

const markReloadedAt = (at: number): boolean => {
  try {
    window.sessionStorage.setItem(KEY_CHUNK_RELOADED_AT, String(at));
    return window.sessionStorage.getItem(KEY_CHUNK_RELOADED_AT) === String(at);
  } catch {
    return false;
  }
};

export const handleChunkLoadError = (
  event: Event,
  { collectUnsavedWork, reload, now = Date.now }: ChunkRecoveryOptions,
) => {
  if (collectUnsavedWork()) {
    showUpdateNotice(CHUNK_NOTICE_BUILD);
    return;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const lastReloadAt = readReloadedAt();
  const at = now();

  if (lastReloadAt !== null && at - lastReloadAt < RETRY_WINDOW_MS) return;
  if (!markReloadedAt(at)) return;

  event.preventDefault();
  reload();
};

let uninstall: (() => void) | null = null;

export const installChunkRecovery = (options: ChunkRecoveryOptions) => {
  if (uninstall) return;

  const listener = (event: Event) => {
    handleChunkLoadError(event, options);
  };

  window.addEventListener('vite:preloadError', listener);
  uninstall = () => {
    window.removeEventListener('vite:preloadError', listener);
  };
};

export const resetChunkRecoveryForTests = () => {
  uninstall?.();
  uninstall = null;
};
