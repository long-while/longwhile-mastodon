import { useCallback } from 'react';
import type { FC } from 'react';

import { useIntl } from 'react-intl';

import DotsIcon from '@/images/tabler/dots.svg?react';
import { Icon } from 'mastodon/components/icon';
import type { UnreadCounts } from 'mastodon/features/multi_account/unread_badges';
import type { MultiAccountEntry } from 'mastodon/types/multi_account';

import { UnreadBadge } from './account_sheet';
import { messages } from './account_switcher_messages';

export const MAX_STRIP_ACCOUNTS = 2;

interface AccountAvatarStripProps {
  accounts: readonly MultiAccountEntry[];
  unreadCounts: UnreadCounts;
  isBusy: boolean;
  onSwitch: (accountId: string) => void;
  onOpenSheet: () => void;
}

export const pickStripAccounts = (
  accounts: readonly MultiAccountEntry[],
): MultiAccountEntry[] => accounts.slice(0, MAX_STRIP_ACCOUNTS);

export const hasHiddenUnread = (
  accounts: readonly MultiAccountEntry[],
  unreadCounts: UnreadCounts,
): boolean =>
  accounts
    .slice(MAX_STRIP_ACCOUNTS)
    .some((entry) => (unreadCounts[entry.id] ?? 0) > 0);

interface StripAvatarProps {
  entry: MultiAccountEntry;
  count: number;
  isBusy: boolean;
  onSwitch: (accountId: string) => void;
}

const StripAvatar: FC<StripAvatarProps> = ({
  entry,
  count,
  isBusy,
  onSwitch,
}) => {
  const intl = useIntl();
  const name = entry.displayName || entry.acct || entry.id;
  const handleClick = useCallback(() => {
    onSwitch(entry.id);
  }, [entry.id, onSwitch]);
  const avatar = entry.avatar;

  return (
    <button
      type='button'
      className='lw-account-strip__avatar-button'
      onClick={handleClick}
      disabled={isBusy}
      aria-label={intl.formatMessage(messages.stripSwitchTo, { name })}
    >
      {avatar ? (
        <img
          src={avatar}
          alt=''
          className='lw-account-strip__avatar'
          draggable={false}
        />
      ) : (
        <span className='lw-account-strip__avatar' aria-hidden='true' />
      )}
      <UnreadBadge count={count} compact />
    </button>
  );
};

export const AccountAvatarStrip: FC<AccountAvatarStripProps> = ({
  accounts,
  unreadCounts,
  isBusy,
  onSwitch,
  onOpenSheet,
}) => {
  const intl = useIntl();
  const shown = pickStripAccounts(accounts);
  const hiddenUnread = hasHiddenUnread(accounts, unreadCounts);

  return (
    <div className='lw-account-strip'>
      {shown.map((entry) => (
        <StripAvatar
          key={entry.id}
          entry={entry}
          count={unreadCounts[entry.id] ?? 0}
          isBusy={isBusy}
          onSwitch={onSwitch}
        />
      ))}

      <button
        type='button'
        className='lw-account-strip__more'
        onClick={onOpenSheet}
        aria-haspopup='dialog'
        aria-label={intl.formatMessage(
          hiddenUnread ? messages.stripMoreUnread : messages.switchAccount,
        )}
      >
        <Icon id='account-strip-more' icon={DotsIcon} />
        {hiddenUnread && (
          <span className='lw-account-strip__dot' aria-hidden='true' />
        )}
      </button>
    </div>
  );
};
