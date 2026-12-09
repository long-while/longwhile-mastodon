import { useCallback } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import { requestPendingMentionDismissal } from 'mastodon/actions/pending_mentions';
import type { Status } from 'mastodon/models/status';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { SwipeDismissItem } from './swipe_dismiss_item';

const messages = defineMessages({
  dismiss: {
    id: 'status.dismiss_pending_mention',
    defaultMessage: 'Stop waiting',
  },
});

export const SwipeableMention: React.FC<{
  statusId: string | undefined;
  children: React.ReactNode;
}> = ({ statusId, children }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const status: Status | undefined = useAppSelector((state) =>
    statusId ? state.statuses.get(statusId) : undefined,
  );

  const handleDismiss = useCallback(async () => {
    if (!status) return;

    await dispatch(requestPendingMentionDismissal({ status }));
  }, [dispatch, status]);

  return (
    <SwipeDismissItem
      label={intl.formatMessage(messages.dismiss)}
      disabled={!status}
      onDismiss={handleDismiss}
    >
      {children}
    </SwipeDismissItem>
  );
};
