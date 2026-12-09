import { Map as ImmutableMap } from 'immutable';

import {
  SAVE_DELAY_MS,
  clearComposeDrafts,
  draftFromCompose,
  installComposeDraft,
  readComposeDraft,
  removeComposeDraft,
  writeComposeDraft,
} from '../compose_draft';

type Listener = () => void;

const composeState = (overrides: Record<string, unknown> = {}) =>
  ImmutableMap<string, unknown>({
    id: null,
    scheduled_status_id: null,
    text: '',
    spoiler: false,
    spoiler_text: '',
    privacy: 'private',
    ...overrides,
  });

const fakeStore = (initial = composeState()) => {
  let compose = initial;
  const listeners = new Set<Listener>();
  const dispatched: { type: string; [key: string]: unknown }[] = [];

  const store = {
    getState: () => ({ compose }),
    dispatch: (action: { type: string }) => {
      dispatched.push(action);
      return action;
    },
    subscribe: (listener: Listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  const setCompose = (next: typeof compose) => {
    compose = next;
    listeners.forEach((listener) => {
      listener();
    });
  };

  return { store: store as never, dispatched, setCompose };
};

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('compose draft', () => {
  let uninstall: (() => void) | undefined;

  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    uninstall?.();
    uninstall = undefined;
    setVisibility('visible');
    vi.useRealTimers();
  });

  it('keeps drafts apart per account', () => {
    writeComposeDraft('A', {
      text: 'from A',
      spoiler: false,
      spoilerText: '',
      visibility: 'public',
    });

    expect(readComposeDraft('A')?.text).toBe('from A');
    expect(readComposeDraft('B')).toBeNull();
  });

  it('removes the entry when the draft is emptied', () => {
    writeComposeDraft('A', {
      text: 'x',
      spoiler: false,
      spoilerText: '',
      visibility: null,
    });
    writeComposeDraft('A', {
      text: '  ',
      spoiler: false,
      spoilerText: '',
      visibility: null,
    });

    expect(window.localStorage.getItem('compose_draft:A')).toBeNull();
  });

  it('ignores broken or foreign values', () => {
    window.localStorage.setItem('compose_draft:A', '{not json');
    expect(readComposeDraft('A')).toBeNull();

    window.localStorage.setItem(
      'compose_draft:A',
      JSON.stringify({ text: 'ok', visibility: 'everyone' }),
    );
    expect(readComposeDraft('A')).toEqual({
      text: 'ok',
      spoiler: false,
      spoilerText: '',
      visibility: null,
    });
  });

  it('never saves while editing an existing or scheduled post', () => {
    expect(
      draftFromCompose(composeState({ id: '1', text: 'edit' })),
    ).toBeNull();
    expect(
      draftFromCompose(
        composeState({ scheduled_status_id: '9', text: 'later' }),
      ),
    ).toBeNull();
  });

  it('saves what is being typed a moment later', () => {
    const { store, setCompose } = fakeStore();
    uninstall = installComposeDraft(store, 'A');

    setCompose(composeState({ text: '쓰던 글' }));
    expect(readComposeDraft('A')).toBeNull();

    vi.advanceTimersByTime(SAVE_DELAY_MS);
    expect(readComposeDraft('A')?.text).toBe('쓰던 글');
  });

  it('saves immediately when the app is hidden', () => {
    const { store, setCompose } = fakeStore();
    uninstall = installComposeDraft(store, 'A');

    setCompose(
      composeState({
        text: '숨기기 직전',
        spoiler: true,
        spoiler_text: '경고',
      }),
    );
    setVisibility('hidden');

    expect(readComposeDraft('A')).toEqual({
      text: '숨기기 직전',
      spoiler: true,
      spoilerText: '경고',
      visibility: 'private',
    });
  });

  it('forgets the draft once the post is sent and the box is empty again', () => {
    writeComposeDraft('A', {
      text: 'old',
      spoiler: false,
      spoilerText: '',
      visibility: null,
    });
    const { store, setCompose } = fakeStore(composeState({ text: 'old' }));
    uninstall = installComposeDraft(store, 'A');

    setCompose(composeState({ text: '' }));
    vi.advanceTimersByTime(SAVE_DELAY_MS);

    expect(readComposeDraft('A')).toBeNull();
  });

  it('restores the draft into an empty compose box on start', () => {
    writeComposeDraft('A', {
      text: '되살림',
      spoiler: true,
      spoilerText: 'CW',
      visibility: 'unlisted',
    });
    const { store, dispatched } = fakeStore();
    uninstall = installComposeDraft(store, 'A');

    expect(dispatched.map((action) => action.type)).toEqual([
      'COMPOSE_VISIBILITY_CHANGE',
      'COMPOSE_SPOILERNESS_CHANGE',
      'COMPOSE_SPOILER_TEXT_CHANGE',
      'COMPOSE_CHANGE',
    ]);
    expect(dispatched.at(-1)).toMatchObject({ text: '되살림' });
  });

  it('does not overwrite what is already in the compose box', () => {
    writeComposeDraft('A', {
      text: '옛 초안',
      spoiler: false,
      spoilerText: '',
      visibility: null,
    });
    const { store, dispatched } = fakeStore(
      composeState({ text: '지금 쓰는 중' }),
    );
    uninstall = installComposeDraft(store, 'A');

    expect(dispatched).toEqual([]);
  });

  it('does not write the draft back after log out cleared it', () => {
    const { store, setCompose } = fakeStore();
    uninstall = installComposeDraft(store, 'A');

    setCompose(composeState({ text: '로그아웃 직전' }));
    clearComposeDrafts();
    window.dispatchEvent(new Event('pagehide'));
    setVisibility('hidden');
    vi.advanceTimersByTime(SAVE_DELAY_MS);

    expect(window.localStorage.getItem('compose_draft:A')).toBeNull();
  });

  it('does not write the draft back after its account was removed from this device', () => {
    const { store, setCompose } = fakeStore();
    uninstall = installComposeDraft(store, 'A');

    setCompose(composeState({ text: '제거 직전' }));
    removeComposeDraft('A');
    setVisibility('hidden');

    expect(window.localStorage.getItem('compose_draft:A')).toBeNull();
  });

  it('does not bring back a draft another tab already posted', () => {
    writeComposeDraft('A', {
      text: 'hello',
      spoiler: false,
      spoilerText: '',
      visibility: 'private',
    });
    const { store, setCompose } = fakeStore();
    uninstall = installComposeDraft(store, 'A');
    setCompose(composeState({ text: 'hello' }));
    vi.advanceTimersByTime(SAVE_DELAY_MS);

    window.localStorage.removeItem('compose_draft:A');
    setVisibility('hidden');

    expect(window.localStorage.getItem('compose_draft:A')).toBeNull();
  });

  it('does not save a toot that is being posted right now', () => {
    const { store, setCompose } = fakeStore();
    uninstall = installComposeDraft(store, 'A');

    setCompose(composeState({ text: '올리는 중', is_submitting: true }));
    setVisibility('hidden');

    expect(readComposeDraft('A')).toBeNull();
  });

  it('clears every account on this device', () => {
    writeComposeDraft('A', {
      text: 'a',
      spoiler: false,
      spoilerText: '',
      visibility: null,
    });
    writeComposeDraft('B', {
      text: 'b',
      spoiler: false,
      spoilerText: '',
      visibility: null,
    });
    window.localStorage.setItem('unrelated', 'keep');

    clearComposeDrafts();

    expect(readComposeDraft('A')).toBeNull();
    expect(readComposeDraft('B')).toBeNull();
    expect(window.localStorage.getItem('unrelated')).toBe('keep');
  });
});
