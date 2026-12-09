import { useCallback } from 'react';

import { FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';

import type { FollowCleanupOperation } from 'mastodon/api_types/follow_cleanup';

import { DANGEROUS_OPERATIONS } from '../logic';
import { actionMessages, messages } from '../messages';

const ActionButton: React.FC<{
  operation: FollowCleanupOperation;
  disabled: boolean;
  onAction: (operation: FollowCleanupOperation) => void;
}> = ({ operation, disabled, onAction }) => {
  const intl = useIntl();

  const handleClick = useCallback(() => {
    onAction(operation);
  }, [operation, onAction]);

  return (
    <button
      type='button'
      className={classNames('follow-cleanup-bar__button', {
        'follow-cleanup-bar__button--danger':
          DANGEROUS_OPERATIONS.has(operation),
      })}
      disabled={disabled}
      onClick={handleClick}
    >
      {intl.formatMessage(actionMessages[operation])}
    </button>
  );
};

export const FollowCleanupActionBar: React.FC<{
  selectedCount: number;
  operations: readonly FollowCleanupOperation[];
  busy: boolean;
  onAction: (operation: FollowCleanupOperation) => void;
}> = ({ selectedCount, operations, busy, onAction }) => {
  const intl = useIntl();

  if (selectedCount === 0) return null;

  return (
    <div
      className='follow-cleanup-bar'
      role='toolbar'
      aria-label={intl.formatMessage(messages.toolbar)}
      aria-busy={busy || undefined}
    >
      <span className='follow-cleanup-bar__count' aria-live='polite'>
        <FormattedMessage
          id='follow_cleanup.selected'
          defaultMessage='{count} selected'
          values={{ count: intl.formatNumber(selectedCount) }}
        />
      </span>

      <div className='follow-cleanup-bar__actions'>
        {operations.map((operation) => (
          <ActionButton
            key={operation}
            operation={operation}
            disabled={busy}
            onAction={onAction}
          />
        ))}
      </div>
    </div>
  );
};
