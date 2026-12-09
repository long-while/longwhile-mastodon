import { defineMessages } from 'react-intl';

import type { Store } from '@reduxjs/toolkit';

import { showAlert } from 'mastodon/actions/alerts';
import { registerAccount } from 'mastodon/actions/multi_account';
import { consumeAuthorizationCode } from 'mastodon/api/multi_accounts';
import type { MultiAccountEntry } from 'mastodon/types/multi_account';

import type { ConsumedAccount } from './redirect_flow';
import { resumePendingAdd } from './redirect_flow';

const messages = defineMessages({
  added: {
    id: 'account_switcher.add_resumed',
    defaultMessage:
      'The account was added. You can switch accounts from the account menu.',
  },
  failed: {
    id: 'account_switcher.add_resume_failed',
    defaultMessage: 'Failed to add the account: {reason}',
  },
});

const toEntry = ({ account }: ConsumedAccount): MultiAccountEntry => ({
  id: account.id,
  acct: account.acct,
  displayName: account.display_name || account.username,
  avatar: account.avatar || account.avatar_static,
  encryptedTokenRef: '',
  lastUsedAt: new Date().toISOString(),
});

export const resumePendingAddOnBoot = async (
  store: Store,
  sessionAccountId: string | null,
): Promise<void> => {
  const result = await resumePendingAdd({
    sessionAccountId,
    consume: consumeAuthorizationCode,
    register: async (consumed) => {
      await (store.dispatch as (action: unknown) => Promise<void>)(
        registerAccount(toEntry(consumed), consumed.token),
      );
    },
  });

  if (result.status === 'added') {
    store.dispatch(showAlert({ message: messages.added }));
    return;
  }

  if (result.status === 'failed' && result.mode === 'redirect') {
    store.dispatch(
      showAlert({
        message: messages.failed,
        values: { reason: result.message },
      }),
    );
  }
};
