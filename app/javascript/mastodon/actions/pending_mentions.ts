import { defineMessages } from 'react-intl';

import { showAlert } from 'mastodon/actions/alerts';
import { toggleFavourite } from 'mastodon/actions/interactions';
import { openModal } from 'mastodon/actions/modal';
import { changeSetting } from 'mastodon/actions/settings';
import {
  apiDismissPendingMention,
  apiRestorePendingMention,
} from 'mastodon/api/pending_mentions';
import type { Status } from 'mastodon/models/status';
import { selectPendingMentionDismissAction } from 'mastodon/selectors/settings';
import {
  createAppAsyncThunk,
  createDataLoadingThunk,
} from 'mastodon/store/typed_functions';

export type PendingMentionDismissAction = 'favourite' | 'plain';

export const PENDING_MENTION_DISMISS_SETTING = [
  'pendingMentions',
  'dismissAction',
] as const;

const messages = defineMessages({
  dismissed: {
    id: 'pending-mentions.dismissed',
    defaultMessage: 'Removed from the queue.',
  },
  undo: { id: 'pending-mentions.undo', defaultMessage: 'Undo' },
  dismissFailed: {
    id: 'pending-mentions.dismiss_failed',
    defaultMessage: "Couldn't remove it from the queue. Please try again.",
  },
  restoreFailed: {
    id: 'pending-mentions.restore_failed',
    defaultMessage: "Couldn't undo that. Please try again.",
  },
});

export const dismissPendingMention = createDataLoadingThunk(
  'pendingMentions/dismiss',
  ({ statusId }: { statusId: string; skipAlert?: boolean }) =>
    apiDismissPendingMention(statusId),
  { useLoadingBar: false },
);

export const restorePendingMention = createDataLoadingThunk(
  'pendingMentions/restore',
  ({ statusId }: { statusId: string; skipAlert?: boolean }) =>
    apiRestorePendingMention(statusId),
  { useLoadingBar: false },
);

export const performPendingMentionDismissal = createAppAsyncThunk(
  'pendingMentions/perform',
  async (
    {
      status,
      action,
      remember,
    }: {
      status: Status;
      action: PendingMentionDismissAction;
      remember: boolean;
    },
    { dispatch },
  ) => {
    const statusId = status.get('id') as string;

    try {
      await dispatch(
        dismissPendingMention({ statusId, skipAlert: true }),
      ).unwrap();
    } catch {
      dispatch(showAlert({ message: messages.dismissFailed }));
      return;
    }

    if (remember) {
      dispatch(changeSetting([...PENDING_MENTION_DISMISS_SETTING], action));
    }

    if (action === 'favourite' && !status.get('favourited')) {
      dispatch(toggleFavourite(statusId));
    }

    dispatch(
      showAlert({
        message: messages.dismissed,
        action: messages.undo,
        onClick: () => {
          void dispatch(restorePendingMention({ statusId, skipAlert: true }))
            .unwrap()
            .catch(() => {
              dispatch(showAlert({ message: messages.restoreFailed }));
            });
        },
      }),
    );
  },
);

export const requestPendingMentionDismissal = createAppAsyncThunk(
  'pendingMentions/request',
  ({ status }: { status: Status }, { dispatch, getState }) => {
    const action = status.get('favourited')
      ? 'plain'
      : selectPendingMentionDismissAction(getState());

    if (action) {
      void dispatch(
        performPendingMentionDismissal({ status, action, remember: false }),
      );
      return;
    }

    dispatch(
      openModal({
        modalType: 'CONFIRM_DISMISS_PENDING_MENTION',
        modalProps: { statusId: status.get('id') as string },
      }),
    );
  },
);
