import { useCallback } from 'react';

import { Avatar } from 'mastodon/components/avatar';
import { DisplayName } from 'mastodon/components/display_name';
import { useAppSelector } from 'mastodon/store';

export const FollowCleanupRow: React.FC<{
  accountId: string;
  checked: boolean;
  disabled: boolean;
  onToggle: (accountId: string) => void;
}> = ({ accountId, checked, disabled, onToggle }) => {
  const account = useAppSelector((state) => state.accounts.get(accountId));

  const handleChange = useCallback(() => {
    onToggle(accountId);
  }, [accountId, onToggle]);

  return (
    <label className='follow-cleanup-row'>
      <input
        type='checkbox'
        className='follow-cleanup-row__checkbox'
        checked={checked}
        disabled={disabled}
        onChange={handleChange}
      />

      <span className='follow-cleanup-row__avatar'>
        <Avatar account={account} size={40} />
      </span>

      <span className='follow-cleanup-row__name'>
        <DisplayName account={account} />
      </span>
    </label>
  );
};
