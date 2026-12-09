import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

const messages = defineMessages({
  toolbar: {
    id: 'messages.categories.select.toolbar',
    defaultMessage: 'Actions for selected conversations',
  },
});

export const RoomSelectActions: React.FC<{
  selectedCount: number;
  visibleCount: number;
  canRemove: boolean;
  busy: boolean;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onMove: () => void;
  onRemove: () => void;
}> = ({
  selectedCount,
  visibleCount,
  canRemove,
  busy,
  onSelectAll,
  onClearSelection,
  onMove,
  onRemove,
}) => {
  const intl = useIntl();
  const nothing = selectedCount === 0;

  return (
    <div
      className='bookmark-select-actions dm-room-select-actions'
      role='toolbar'
      aria-label={intl.formatMessage(messages.toolbar)}
      aria-busy={busy}
    >
      <button
        type='button'
        className='bookmark-select-actions__button'
        onClick={nothing ? onSelectAll : onClearSelection}
        disabled={busy || visibleCount === 0}
      >
        {nothing ? (
          <FormattedMessage
            id='messages.categories.select.all'
            defaultMessage='Select all'
          />
        ) : (
          <>
            <FormattedMessage
              id='messages.categories.select.clear'
              defaultMessage='Deselect all'
            />{' '}
            <span className='bookmark-select-actions__count'>
              ({selectedCount})
            </span>
          </>
        )}
      </button>

      <button
        type='button'
        className='bookmark-select-actions__button'
        onClick={onMove}
        disabled={busy || nothing}
      >
        <FormattedMessage
          id='messages.categories.select.move'
          defaultMessage='Move to folder'
        />
      </button>

      <button
        type='button'
        className='bookmark-select-actions__button'
        onClick={onRemove}
        disabled={busy || nothing || !canRemove}
      >
        <FormattedMessage
          id='messages.categories.select.remove'
          defaultMessage='Remove from folder'
        />
      </button>
    </div>
  );
};
