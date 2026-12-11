import type { IntlShape } from 'react-intl';
import { defineMessages } from 'react-intl';

import { showAlert } from 'mastodon/actions/alerts';
import { saveDmDraft } from 'mastodon/actions/dm_drafts';
import { leaveDmRoom } from 'mastodon/actions/dm_rooms';
import { openModal } from 'mastodon/actions/modal';
import type { AppDispatch } from 'mastodon/store';

const messages = defineMessages({
  title: {
    id: 'confirmations.leave_dm_room.title',
    defaultMessage: 'Leave this conversation?',
  },
  message: {
    id: 'confirmations.leave_dm_room.message',
    defaultMessage:
      'The messages are not deleted, and the conversation comes back if you receive a new message.',
  },
  confirm: {
    id: 'confirmations.leave_dm_room.confirm',
    defaultMessage: 'Leave',
  },
  failed: {
    id: 'messages.leave_failed',
    defaultMessage: 'Could not leave the conversation. Try again.',
  },
});

export const confirmLeaveRoom = (
  dispatch: AppDispatch,
  intl: IntlShape,
  roomId: string,
  onLeft?: () => void,
) => {
  dispatch(
    openModal({
      modalType: 'CONFIRM',
      modalProps: {
        title: intl.formatMessage(messages.title),
        message: intl.formatMessage(messages.message),
        confirm: intl.formatMessage(messages.confirm),
        onConfirm: () => {
          dispatch(leaveDmRoom({ roomId, skipAlert: true }))
            .unwrap()
            .then(
              () => {
                void dispatch(saveDmDraft({ roomId, text: '' }));
                onLeft?.();

                return undefined;
              },
              () => {
                dispatch(
                  showAlert({ message: intl.formatMessage(messages.failed) }),
                );
              },
            )
            .catch((error: unknown) => {
              console.error('Failed after leaving the DM room:', error);
            });
        },
      },
    }),
  );
};
