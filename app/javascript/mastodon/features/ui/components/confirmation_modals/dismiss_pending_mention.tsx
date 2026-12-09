import { useCallback, useState } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import MessageCircleXIcon from '@/styles/bird-theme-svg/message-circle-x.svg?react';
import { performPendingMentionDismissal } from 'mastodon/actions/pending_mentions';
import type { PendingMentionDismissAction } from 'mastodon/actions/pending_mentions';
import { CheckBox } from 'mastodon/components/check_box';
import type { Status } from 'mastodon/models/status';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import type { BaseConfirmationModalProps } from './confirmation_modal';
import { ConfirmationModal } from './confirmation_modal';

const messages = defineMessages({
  title: {
    id: 'confirmations.dismiss_pending_mention.title',
    defaultMessage: 'Remove this mention from the queue?',
  },
  message: {
    id: 'confirmations.dismiss_pending_mention.message',
    defaultMessage:
      'If needed, favourite it first to let them know the thread is over.',
  },
  favouriteAndDismiss: {
    id: 'confirmations.dismiss_pending_mention.favourite_and_dismiss',
    defaultMessage: 'Favourite and remove',
  },
  dismiss: {
    id: 'confirmations.dismiss_pending_mention.dismiss',
    defaultMessage: 'Just remove',
  },
  remember: {
    id: 'confirmations.dismiss_pending_mention.remember',
    defaultMessage: "Don't ask again",
  },
});

const HeartIcon: React.FC = () => (
  <svg
    className='icon icon-pending-heart'
    viewBox='0 0 24 24'
    aria-hidden='true'
    focusable='false'
  >
    <path d='M2.44,8.87c0-3.17,2.35-5.75,5.26-5.75,1.49,0,2.91.69,3.91,1.91.2.24.54.25.76.03,0,0,.02-.02.03-.03,1.93-2.37,5.24-2.58,7.41-.47,1.13,1.09,1.77,2.66,1.76,4.31,0,2.39-1.43,4.18-2.87,5.75l-5.25,5.55c-.69.87-1.9.96-2.7.2-.06-.06-.12-.12-.17-.18l-5.26-5.57c-1.43-1.57-2.87-3.34-2.87-5.75' />
  </svg>
);

export const ConfirmDismissPendingMentionModal: React.FC<
  { statusId: string } & BaseConfirmationModalProps
> = ({ statusId, onClose }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const status: Status | undefined = useAppSelector((state) =>
    state.statuses.get(statusId),
  );
  const [remember, setRemember] = useState(false);

  const handleRememberChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setRemember(event.target.checked);
    },
    [],
  );

  const perform = useCallback(
    (action: PendingMentionDismissAction) => {
      if (!status) return;

      void dispatch(performPendingMentionDismissal({ status, action, remember }));
    },
    [dispatch, status, remember],
  );

  const handleFavouriteAndDismiss = useCallback(() => {
    perform('favourite');
  }, [perform]);

  const handleDismiss = useCallback(() => {
    perform('plain');
  }, [perform]);

  return (
    <ConfirmationModal
      title={intl.formatMessage(messages.title)}
      message={
        <>
          {intl.formatMessage(messages.message)}
          <span className='confirmation-modal__option'>
            <CheckBox
              name='remember_pending_mention_dismissal'
              value='1'
              checked={remember}
              onChange={handleRememberChange}
              label={intl.formatMessage(messages.remember)}
            />
          </span>
        </>
      }
      confirm={
        <span className='pending-dismiss-modal__label'>
          <HeartIcon />
          {intl.formatMessage(messages.favouriteAndDismiss)}
        </span>
      }
      secondary={
        <span className='pending-dismiss-modal__label'>
          <MessageCircleXIcon className='icon icon-message-circle-x' aria-hidden />
          {intl.formatMessage(messages.dismiss)}
        </span>
      }
      confirmDisabled={!status}
      onConfirm={handleFavouriteAndDismiss}
      onSecondary={handleDismiss}
      onClose={onClose}
    />
  );
};
