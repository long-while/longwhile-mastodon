import { useCallback } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import ChevronLeftIcon from '@/material-icons/400-24px/chevron_left.svg?react';
import ChevronRightIcon from '@/material-icons/400-24px/chevron_right.svg?react';
import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import PushPinIcon from '@/material-icons/400-24px/push_pin.svg?react';
import { Icon } from 'mastodon/components/icon';
import { useAppHistory } from 'mastodon/components/router';

const messages = defineMessages({
  pin: { id: 'column_header.pin', defaultMessage: 'Pin' },
  unpin: { id: 'column_header.unpin', defaultMessage: 'Unpin' },
  moveLeft: {
    id: 'column_header.moveLeft_settings',
    defaultMessage: 'Move column to the left',
  },
  moveRight: {
    id: 'column_header.moveRight_settings',
    defaultMessage: 'Move column to the right',
  },
});

interface Props {
  pinned: boolean;
  onPin: () => void;
  onMove?: (direction: number) => void;
}

export const DeckColumnControls: React.FC<Props> = ({
  pinned,
  onPin,
  onMove,
}) => {
  const intl = useIntl();
  const history = useAppHistory();

  const handlePin = useCallback(() => {
    if (!pinned) {
      history.replace('/');
    }

    onPin();
  }, [history, pinned, onPin]);

  const handleMoveLeft = useCallback(() => {
    onMove?.(-1);
  }, [onMove]);

  const handleMoveRight = useCallback(() => {
    onMove?.(1);
  }, [onMove]);

  if (!pinned) {
    const label = intl.formatMessage(messages.pin);

    return (
      <div className='deck-column-controls'>
        <button
          type='button'
          className='deck-column-controls__button'
          title={label}
          aria-label={label}
          onClick={handlePin}
        >
          <Icon id='push-pin' icon={PushPinIcon} />
        </button>
      </div>
    );
  }

  const moveLeftLabel = intl.formatMessage(messages.moveLeft);
  const moveRightLabel = intl.formatMessage(messages.moveRight);
  const unpinLabel = intl.formatMessage(messages.unpin);

  return (
    <div className='deck-column-controls'>
      {onMove && (
        <>
          <button
            type='button'
            className='deck-column-controls__button'
            title={moveLeftLabel}
            aria-label={moveLeftLabel}
            onClick={handleMoveLeft}
          >
            <Icon id='chevron-left' icon={ChevronLeftIcon} />
          </button>
          <button
            type='button'
            className='deck-column-controls__button'
            title={moveRightLabel}
            aria-label={moveRightLabel}
            onClick={handleMoveRight}
          >
            <Icon id='chevron-right' icon={ChevronRightIcon} />
          </button>
        </>
      )}
      <button
        type='button'
        className='deck-column-controls__button'
        title={unpinLabel}
        aria-label={unpinLabel}
        onClick={handlePin}
      >
        <Icon id='times' icon={CloseIcon} />
      </button>
    </div>
  );
};
