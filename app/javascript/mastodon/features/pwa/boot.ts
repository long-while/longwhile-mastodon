import { apiRequest } from 'mastodon/api';
import { readDrafts } from 'mastodon/features/messages/util/drafts';
import { clientBuild } from 'mastodon/initial_state';
import type { store as appStore } from 'mastodon/store';

import {
  documentHasTypedText,
  hasUnsavedWork,
  installAppUpdateCheck,
} from './app_update';
import { installChunkRecovery } from './chunk_recovery';

export const CLIENT_BUILD_TIMEOUT_MS = 10_000;

type AppStore = typeof appStore;

interface ImmutableLike {
  getIn: (path: string[]) => unknown;
}

const sizeOf = (value: unknown): number => {
  if (value && typeof value === 'object' && 'size' in value) {
    return Number((value as { size: unknown }).size) || 0;
  }

  return 0;
};

export const collectUnsavedWork = (store: AppStore, accountId: string) => {
  const state = store.getState() as unknown as ImmutableLike;
  const text = (path: string[]) => {
    const value = state.getIn(path);
    return typeof value === 'string' ? value : '';
  };

  return hasUnsavedWork({
    composeText: text(['compose', 'text']),
    composeSpoilerText: text(['compose', 'spoiler_text']),
    composeMediaCount: sizeOf(state.getIn(['compose', 'media_attachments'])),
    composeHasPoll: state.getIn(['compose', 'poll']) != null,
    composeBusy:
      state.getIn(['compose', 'is_submitting']) === true ||
      state.getIn(['compose', 'is_uploading']) === true,
    modalOpen: sizeOf(state.getIn(['modal', 'stack'])) > 0,
    dmDraftCount: Object.keys(readDrafts(accountId)).length,
    editableFieldHasText: documentHasTypedText(document),
  });
};

export const fetchServerBuild = async () => {
  const { build } = await apiRequest<{ build: string | null }>(
    'GET',
    'v1/client_build',
    { timeout: CLIENT_BUILD_TIMEOUT_MS },
  );
  return build;
};

export const installAppUpdates = (store: AppStore, accountId: string) => {
  const reload = () => {
    window.location.reload();
  };
  const unsavedWork = () => collectUnsavedWork(store, accountId);

  installAppUpdateCheck({
    currentBuild: clientBuild,
    fetchServerBuild,
    collectUnsavedWork: unsavedWork,
    reload,
  });
  installChunkRecovery({ collectUnsavedWork: unsavedWork, reload });
};
