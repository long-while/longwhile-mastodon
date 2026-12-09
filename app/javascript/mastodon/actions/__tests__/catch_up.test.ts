import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CATCH_UP_COOLDOWN_MS,
  VISIBLE_CATCH_UP_DELAY_MS,
  catchUpWithServer,
  installResumeCatchUp,
  resetCatchUpForTests,
} from '../catch_up';
import { connectUserStream, streamingDisconnectAll } from '../streaming';

interface Handlers {
  onConnect: () => void;
  onDisconnect: () => void;
}

let handlers: Handlers | null = null;
let resolveNotifications: (() => void) | null = null;

vi.mock('mastodon/initial_state', () => ({ dmChatEnabled: true, me: '1' }));

vi.mock('../../stream', () => ({
  connectStream:
    (
      _channel: string,
      _params: unknown,
      build: (dispatch: unknown, getState: unknown) => Handlers,
    ) =>
    (dispatch: unknown, getState: unknown) => {
      handlers = build(dispatch, getState);
      return () => undefined;
    },
}));

vi.mock('../notification_groups', () => ({
  pollRecentNotifications: () => () =>
    new Promise<void>((resolve) => {
      calls.push('notifications');
      resolveNotifications = resolve;
    }),
  processNewNotificationForGroups: vi.fn(),
  refreshStaleNotificationGroups: vi.fn(),
}));
vi.mock('../markers', () => ({
  fetchMarkers: () => () => {
    calls.push('markers');
    return Promise.resolve();
  },
}));
vi.mock('../dm_rooms', () => ({
  fetchDmRooms: () => () => {
    calls.push('dm_rooms');
    return Promise.resolve();
  },
  pollDmChat: vi.fn(),
  dmChatStreamUpdate: vi.fn(),
  setDmStreamConnected: vi.fn(),
  dmMessageReceived: vi.fn(),
  updateDmReadState: vi.fn(),
}));
vi.mock('../announcements', () => ({
  fetchAnnouncements: (done: () => void) => () => {
    calls.push('announcements');
    done();
  },
  updateAnnouncements: vi.fn(),
  updateReaction: vi.fn(),
  deleteAnnouncement: vi.fn(),
}));
vi.mock('../server', () => ({
  fetchServer: () => () => {
    calls.push('server');
  },
}));
vi.mock('../timelines', () => ({
  connectTimeline: () => ({ type: 'timeline/connect' }),
  disconnectTimeline: () => ({ type: 'timeline/disconnect' }),
  fillHomeTimelineGaps: () => () => {
    calls.push('home_gaps');
  },
  updateTimeline: vi.fn(),
  deleteFromTimelines: vi.fn(),
  expandHomeTimeline: vi.fn(),
  fillPublicTimelineGaps: vi.fn(),
  fillCommunityTimelineGaps: vi.fn(),
  fillListTimelineGaps: vi.fn(),
}));

const calls: string[] = [];

const dispatch = (action: unknown): unknown => {
  if (typeof action === 'function') {
    return (action as (d: unknown, g: unknown) => unknown)(dispatch, () => ({
      getIn: () => undefined,
    }));
  }

  return action;
};

const count = (name: string) => calls.filter((c) => c === name).length;

const finishNotifications = async () => {
  resolveNotifications?.();
  resolveNotifications = null;
  await vi.advanceTimersByTimeAsync(0);
};

const setVisibility = (state: 'hidden' | 'visible') => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('catching up after the app comes back', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    calls.length = 0;
    handlers = null;
    resetCatchUpForTests();
  });

  afterEach(() => {
    streamingDisconnectAll()(dispatch);
    vi.useRealTimers();
  });

  it('only fills the home gap on the first connect', () => {
    dispatch(connectUserStream());
    handlers?.onConnect();

    expect(calls).toEqual(['home_gaps']);
  });

  it('refreshes notifications, markers, DM rooms and announcements on reconnect', async () => {
    dispatch(connectUserStream());
    handlers?.onConnect();
    handlers?.onDisconnect();
    handlers?.onConnect();
    await finishNotifications();

    expect(count('notifications')).toBe(1);
    expect(count('markers')).toBe(1);
    expect(count('dm_rooms')).toBe(1);
    expect(count('announcements')).toBe(1);
  });

  it('runs one at a time and once more if a reconnect lands mid-flight', async () => {
    void dispatch(catchUpWithServer({ force: true }));
    void dispatch(catchUpWithServer({ force: true }));
    void dispatch(catchUpWithServer({ force: true }));

    expect(count('notifications')).toBe(1);

    await finishNotifications();
    expect(count('notifications')).toBe(2);

    await finishNotifications();
    expect(count('notifications')).toBe(2);
  });

  it('skips a non-forced run inside the cooldown', async () => {
    void dispatch(catchUpWithServer());
    await finishNotifications();
    void dispatch(catchUpWithServer());

    expect(count('notifications')).toBe(1);

    vi.advanceTimersByTime(CATCH_UP_COOLDOWN_MS);
    void dispatch(catchUpWithServer());
    expect(count('notifications')).toBe(2);
    await finishNotifications();
  });

  it('leaves DM rooms to the fallback poller when it is running', async () => {
    void dispatch(catchUpWithServer({ force: true, skipDmRooms: () => true }));
    await finishNotifications();

    expect(count('dm_rooms')).toBe(0);
  });
});

describe('installResumeCatchUp', () => {
  let now = 0;
  let remove: () => void = () => undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    calls.length = 0;
    now = 0;
    resetCatchUpForTests();
    setVisibility('visible');
    remove = installResumeCatchUp(dispatch as never, {}, () => now);
  });

  afterEach(() => {
    remove();
    vi.useRealTimers();
  });

  it('does nothing after a short glance away', () => {
    setVisibility('hidden');
    now = 30_000;
    setVisibility('visible');
    vi.advanceTimersByTime(VISIBLE_CATCH_UP_DELAY_MS);

    expect(calls).toEqual([]);
  });

  it('catches up after being hidden for over a minute even with the socket open', async () => {
    setVisibility('hidden');
    now = 61_000;
    setVisibility('visible');
    vi.advanceTimersByTime(VISIBLE_CATCH_UP_DELAY_MS);
    await finishNotifications();

    expect(count('notifications')).toBe(1);
    expect(count('server')).toBe(0);
  });

  it('refetches the server settings after five minutes away', async () => {
    setVisibility('hidden');
    now = 5 * 60_000;
    setVisibility('visible');
    vi.advanceTimersByTime(VISIBLE_CATCH_UP_DELAY_MS);
    await finishNotifications();

    expect(count('server')).toBe(1);
  });
});
