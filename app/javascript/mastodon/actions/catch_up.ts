import { dmChatEnabled } from 'mastodon/initial_state';
import type { AppDispatch } from 'mastodon/store';

import { fetchAnnouncements } from './announcements';
import { fetchDmRooms } from './dm_rooms';
import { fetchMarkers } from './markers';
import { pollRecentNotifications } from './notification_groups';
import { fetchServer } from './server';

export const CATCH_UP_AFTER_HIDDEN_MS = 60_000;
export const SERVER_REFRESH_AFTER_HIDDEN_MS = 5 * 60_000;

export const VISIBLE_CATCH_UP_DELAY_MS = 2_000;
export const CATCH_UP_COOLDOWN_MS = 15_000;

export interface CatchUpOptions {
  force?: boolean;
  skipDmRooms?: () => boolean;
}

let running: Promise<void> | null = null;
let rerunWith: CatchUpOptions | null = null;
let lastStartedAt = Number.NEGATIVE_INFINITY;

const runCatchUp = async (
  dispatch: AppDispatch,
  { skipDmRooms }: CatchUpOptions,
) => {
  const tasks: Promise<unknown>[] = [
    dispatch(pollRecentNotifications()),
    dispatch(fetchMarkers()),
    new Promise<void>((resolve) => {
      dispatch(fetchAnnouncements(resolve));
    }),
  ];

  if (dmChatEnabled && !skipDmRooms?.()) {
    tasks.push(dispatch(fetchDmRooms({ refresh: true, skipAlert: true })));
  }

  await Promise.allSettled(tasks);
};

export const catchUpWithServer =
  (options: CatchUpOptions = {}) =>
  (dispatch: AppDispatch): Promise<void> => {
    if (running) {
      if (options.force) rerunWith = options;
      return running;
    }

    const now = Date.now();
    if (!options.force && now - lastStartedAt < CATCH_UP_COOLDOWN_MS) {
      return Promise.resolve();
    }

    lastStartedAt = now;
    running = runCatchUp(dispatch, options).finally(() => {
      running = null;

      const next = rerunWith;
      rerunWith = null;
      if (next) void dispatch(catchUpWithServer(next));
    });

    return running;
  };

export const resetCatchUpForTests = () => {
  running = null;
  rerunWith = null;
  lastStartedAt = Number.NEGATIVE_INFINITY;
};

export const installResumeCatchUp = (
  dispatch: AppDispatch,
  options: Omit<CatchUpOptions, 'force'> = {},
  now: () => number = Date.now,
) => {
  let hiddenSince: number | null =
    document.visibilityState === 'hidden' ? now() : null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const resume = (hiddenFor: number) => {
    if (hiddenFor >= SERVER_REFRESH_AFTER_HIDDEN_MS) dispatch(fetchServer());
    if (hiddenFor < CATCH_UP_AFTER_HIDDEN_MS) return;

    clearTimeout(timer);
    timer = setTimeout(() => {
      void dispatch(catchUpWithServer(options));
    }, VISIBLE_CATCH_UP_DELAY_MS);
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'hidden') {
      hiddenSince ??= now();
      return;
    }

    if (hiddenSince === null) return;

    const hiddenFor = now() - hiddenSince;
    hiddenSince = null;
    resume(hiddenFor);
  };

  const handlePageShow = (event: PageTransitionEvent) => {
    if (event.persisted) resume(SERVER_REFRESH_AFTER_HIDDEN_MS);
  };

  document.addEventListener('visibilitychange', handleVisibility);
  window.addEventListener('pageshow', handlePageShow);

  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', handleVisibility);
    window.removeEventListener('pageshow', handlePageShow);
  };
};
