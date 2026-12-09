export const AUTO_RELOAD_AFTER_HIDDEN_MS = 30 * 60 * 1000;
export const CHECK_THROTTLE_MS = 5 * 60 * 1000;
export const CHECK_INTERVAL_MS = 30 * 60 * 1000;

const KEY_RELOADED_FOR = 'lw:app-update:reloaded-for';

export type UpdateDecision = 'none' | 'notify' | 'reload';

export interface UpdateInput {
  currentBuild: string | null;
  serverBuild: string | null;
  hiddenForMs: number;
  hasUnsavedWork: boolean;
  reloadedFor: string | null;
  notifiedFor: string | null;
}

export const decideUpdate = ({
  currentBuild,
  serverBuild,
  hiddenForMs,
  hasUnsavedWork,
  reloadedFor,
  notifiedFor,
}: UpdateInput): UpdateDecision => {
  if (!currentBuild || !serverBuild || currentBuild === serverBuild) {
    return 'none';
  }

  if (reloadedFor === serverBuild) return 'none';

  if (!hasUnsavedWork && hiddenForMs >= AUTO_RELOAD_AFTER_HIDDEN_MS) {
    return 'reload';
  }

  return notifiedFor === serverBuild ? 'none' : 'notify';
};

export interface UnsavedWorkSnapshot {
  composeText: string;
  composeSpoilerText: string;
  composeMediaCount: number;
  composeHasPoll: boolean;
  composeBusy: boolean;
  modalOpen: boolean;
  dmDraftCount: number;
  editableFieldHasText: boolean;
}

export const hasUnsavedWork = (snapshot: UnsavedWorkSnapshot): boolean =>
  snapshot.composeText.trim().length > 0 ||
  snapshot.composeSpoilerText.trim().length > 0 ||
  snapshot.composeMediaCount > 0 ||
  snapshot.composeHasPoll ||
  snapshot.composeBusy ||
  snapshot.modalOpen ||
  snapshot.dmDraftCount > 0 ||
  snapshot.editableFieldHasText;

export const documentHasTypedText = (doc: Document): boolean => {
  for (const field of Array.from(doc.querySelectorAll('textarea'))) {
    if (field.value.trim().length > 0) return true;
  }

  for (const field of Array.from(
    doc.querySelectorAll<HTMLElement>('[contenteditable="true"]'),
  )) {
    if ((field.textContent ?? '').trim().length > 0) return true;
  }

  return false;
};

const session = (): Storage | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

export const readReloadedFor = (): string | null => {
  try {
    return session()?.getItem(KEY_RELOADED_FOR) ?? null;
  } catch {
    return null;
  }
};

export const markReloadedFor = (build: string) => {
  try {
    session()?.setItem(KEY_RELOADED_FOR, build);
  } catch {}
};

export const reloadForUpdate = (
  build: string,
  reload: () => void,
  { force = false }: { force?: boolean } = {},
): boolean => {
  markReloadedFor(build);

  if (!force && readReloadedFor() !== build) return false;

  reload();
  return true;
};

type Listener = () => void;

let availableBuild: string | null = null;
let notifiedFor: string | null = null;
const listeners = new Set<Listener>();

const emit = () => {
  listeners.forEach((listener) => {
    listener();
  });
};

export const subscribeUpdate = (listener: Listener) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

export const getAvailableUpdate = () => availableBuild;

export const showUpdateNotice = (build: string) => {
  notifiedFor = build;
  availableBuild = build;
  emit();
};

export const dismissUpdateNotice = () => {
  availableBuild = null;
  emit();
};

export interface AppUpdateOptions {
  currentBuild: string | null;
  fetchServerBuild: () => Promise<string | null>;
  collectUnsavedWork: () => boolean;
  reload: () => void;
  now?: () => number;
}

let installed = false;

const createChecker = (options: AppUpdateOptions) => {
  const now = options.now ?? Date.now;
  let lastCheckAt = 0;
  let inFlight = false;

  return async (hiddenForMs: number, force = false) => {
    if (inFlight) return;
    if (!force && now() - lastCheckAt < CHECK_THROTTLE_MS) return;

    inFlight = true;
    lastCheckAt = now();

    try {
      const serverBuild = await options.fetchServerBuild();
      const decision = decideUpdate({
        currentBuild: options.currentBuild,
        serverBuild,
        hiddenForMs,
        hasUnsavedWork: options.collectUnsavedWork(),
        reloadedFor: readReloadedFor(),
        notifiedFor,
      });

      if (!serverBuild || decision === 'none') return;

      if (
        decision === 'reload' &&
        reloadForUpdate(serverBuild, options.reload)
      ) {
        return;
      }

      if (notifiedFor !== serverBuild) showUpdateNotice(serverBuild);
    } catch {
      lastCheckAt = 0;
    } finally {
      inFlight = false;
    }
  };
};

let uninstall: (() => void) | null = null;

export const installAppUpdateCheck = (options: AppUpdateOptions) => {
  if (installed || !options.currentBuild) return;
  installed = true;

  const now = options.now ?? Date.now;
  const check = createChecker(options);
  let hiddenAt: number | null = document.hidden ? now() : null;

  const handleVisible = () => {
    const hiddenForMs = hiddenAt === null ? 0 : now() - hiddenAt;
    hiddenAt = null;
    void check(hiddenForMs, hiddenForMs >= CHECK_THROTTLE_MS);
  };

  const handleVisibilityChange = () => {
    if (document.hidden) {
      hiddenAt = now();
      return;
    }

    handleVisible();
  };

  const handlePageShow = (event: PageTransitionEvent) => {
    if (event.persisted) handleVisible();
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pageshow', handlePageShow);

  const interval = window.setInterval(() => {
    if (!document.hidden) void check(0);
  }, CHECK_INTERVAL_MS);

  const container =
    'serviceWorker' in navigator ? navigator.serviceWorker : null;
  let hadController = !!container?.controller;

  const handleControllerChange = () => {
    if (!hadController) {
      hadController = true;
      return;
    }

    void check(0, true);
  };

  container?.addEventListener('controllerchange', handleControllerChange);

  uninstall = () => {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('pageshow', handlePageShow);
    window.clearInterval(interval);
    container?.removeEventListener('controllerchange', handleControllerChange);
  };
};

export const reloadNow = (
  reload: () => void = () => {
    window.location.reload();
  },
) => {
  const build = availableBuild;

  if (build) reloadForUpdate(build, reload, { force: true });
  else reload();
};

export const resetAppUpdateForTests = () => {
  uninstall?.();
  uninstall = null;
  installed = false;
  availableBuild = null;
  notifiedFor = null;
  listeners.clear();
};
