import {
  changeCompose,
  changeComposeSpoilerText,
  changeComposeSpoilerness,
  changeComposeVisibility,
} from 'mastodon/actions/compose';
import type { store as appStore } from 'mastodon/store';

type AppStore = typeof appStore;

const PREFIX = 'compose_draft:';
const VISIBILITIES = ['public', 'unlisted', 'private', 'direct'] as const;

export const SAVE_DELAY_MS = 1_000;

let stopped = false;
let savingFor: string | null = null;

export interface ComposeDraft {
  text: string;
  spoiler: boolean;
  spoilerText: string;
  visibility: (typeof VISIBILITIES)[number] | null;
}

interface ImmutableLike {
  get: (key: string) => unknown;
}

const storage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const keyFor = (accountId: string) => `${PREFIX}${accountId}`;

const isVisibility = (value: unknown): value is ComposeDraft['visibility'] =>
  typeof value === 'string' &&
  (VISIBILITIES as readonly string[]).includes(value);

const isEmpty = (draft: ComposeDraft) =>
  draft.text.trim() === '' && draft.spoilerText.trim() === '';

const MENTION_WORD = /^@[\w.-]+(?:@[\w.-]+)?$/;
const isMentionsOnly = (text: string) =>
  text
    .split(/\s+/)
    .filter((word) => word !== '')
    .every((word) => MENTION_WORD.test(word));

const isDisposable = (draft: ComposeDraft) =>
  isEmpty(draft) ||
  (isMentionsOnly(draft.text) && draft.spoilerText.trim() === '');

export const readComposeDraft = (accountId: string): ComposeDraft | null => {
  try {
    const raw = storage()?.getItem(keyFor(accountId));
    if (!raw) return null;

    const value = JSON.parse(raw) as Partial<ComposeDraft>;
    const draft: ComposeDraft = {
      text: typeof value.text === 'string' ? value.text : '',
      spoiler: value.spoiler === true,
      spoilerText:
        typeof value.spoilerText === 'string' ? value.spoilerText : '',
      visibility: isVisibility(value.visibility) ? value.visibility : null,
    };

    return isDisposable(draft) ? null : draft;
  } catch (error) {
    console.warn(
      `[compose-draft] could not read the draft of ${accountId}`,
      error,
    );
    return null;
  }
};

export const writeComposeDraft = (accountId: string, draft: ComposeDraft) => {
  try {
    const store = storage();
    if (!store) return;

    if (isDisposable(draft)) store.removeItem(keyFor(accountId));
    else store.setItem(keyFor(accountId), JSON.stringify(draft));
  } catch (error) {
    console.warn(
      `[compose-draft] could not save the draft of ${accountId}`,
      error,
    );
  }
};

export const removeComposeDraft = (accountId: string) => {
  if (accountId === savingFor) stopped = true;

  try {
    storage()?.removeItem(keyFor(accountId));
  } catch (error) {
    console.warn(
      `[compose-draft] could not remove the draft of ${accountId}`,
      error,
    );
  }
};

export const clearComposeDrafts = () => {
  stopped = true;

  const store = storage();
  if (!store) return;

  try {
    const keys: string[] = [];

    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index);
      if (key?.startsWith(PREFIX)) keys.push(key);
    }

    keys.forEach((key) => {
      store.removeItem(key);
    });
  } catch (error) {
    console.warn(
      '[compose-draft] could not clear the drafts on this device',
      error,
    );
  }
};

export const draftFromCompose = (
  compose: ImmutableLike,
): ComposeDraft | null => {
  if (compose.get('id') != null || compose.get('scheduled_status_id') != null) {
    return null;
  }

  const text = compose.get('text');
  const spoilerText = compose.get('spoiler_text');
  const visibility = compose.get('privacy');

  return {
    text: typeof text === 'string' ? text : '',
    spoiler: compose.get('spoiler') === true,
    spoilerText: typeof spoilerText === 'string' ? spoilerText : '',
    visibility: isVisibility(visibility) ? visibility : null,
  };
};

const restoreDraft = (store: AppStore, accountId: string) => {
  const draft = readComposeDraft(accountId);
  const current = draftFromCompose(store.getState().compose as ImmutableLike);

  if (!draft || !current || !isEmpty(current)) return;

  if (draft.visibility)
    store.dispatch(changeComposeVisibility(draft.visibility));
  if (draft.spoiler && !current.spoiler)
    store.dispatch(changeComposeSpoilerness());
  if (draft.spoiler)
    store.dispatch(changeComposeSpoilerText(draft.spoilerText));
  store.dispatch(changeCompose(draft.text));
};

const snapshot = (store: AppStore) =>
  draftFromCompose(store.getState().compose as ImmutableLike);

export const installComposeDraft = (store: AppStore, accountId: string) => {
  savingFor = accountId;
  restoreDraft(store, accountId);

  let lastCompose: unknown = store.getState().compose;
  let lastKnown = JSON.stringify(snapshot(store));
  let timer: ReturnType<typeof setTimeout> | null = null;

  const save = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    if (stopped) return;

    if (store.getState().compose.get('is_submitting') === true) return;

    const draft = snapshot(store);
    const serialized = JSON.stringify(draft);
    if (!draft || serialized === lastKnown) return;

    writeComposeDraft(accountId, draft);
    lastKnown = serialized;
  };

  let wasSubmitting = false;

  const dropDraftWhenSubmitStarts = () => {
    const submitting = store.getState().compose.get('is_submitting') === true;
    const started = submitting && !wasSubmitting;

    wasSubmitting = submitting;
    if (!started || stopped || snapshot(store) === null) return;

    if (timer !== null) clearTimeout(timer);
    timer = null;
    lastKnown = '';
    try {
      storage()?.removeItem(keyFor(accountId));
    } catch (error) {
      console.warn(
        `[compose-draft] could not drop the draft of ${accountId} on submit`,
        error,
      );
    }
  };

  const unsubscribe = store.subscribe(() => {
    const compose: unknown = store.getState().compose;
    if (compose === lastCompose) return;

    lastCompose = compose;
    dropDraftWhenSubmitStarts();
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(save, SAVE_DELAY_MS);
  });

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') save();
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', save);

  return () => {
    stopped = false;
    savingFor = null;
    unsubscribe();
    if (timer !== null) clearTimeout(timer);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('pagehide', save);
  };
};
