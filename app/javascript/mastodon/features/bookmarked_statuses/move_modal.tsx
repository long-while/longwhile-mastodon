import { useCallback, useId, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';

import { UNSORTED_FOLDER_ID } from 'mastodon/actions/bookmark_list';
import type { ApiBookmarkFolderJSON } from 'mastodon/api_types/bookmark_folders';
import {
  ModalButton,
  ModalFooter,
  ModalShell,
} from 'mastodon/components/modal_shell';

const messages = defineMessages({
  unsorted: { id: 'bookmark_folders.unsorted', defaultMessage: 'Unsorted' },
  move: { id: 'bookmarks.move.confirm', defaultMessage: 'Move' },
});

interface MoveTarget {
  id: string;
  name: string;
}

const TargetOption: React.FC<{
  target: MoveTarget;
  checked: boolean;
  onPick: (id: string) => void;
}> = ({ target, checked, onPick }) => {
  const handleChange = useCallback(() => {
    onPick(target.id);
  }, [onPick, target.id]);

  return (
    <label
      className={classNames('bookmark-move-modal__option', {
        'bookmark-move-modal__option--checked': checked,
      })}
    >
      <input
        type='radio'
        name='bookmark-move-target'
        className='bookmark-move-modal__radio'
        checked={checked}
        onChange={handleChange}
      />
      <span className='bookmark-move-modal__name'>{target.name}</span>
    </label>
  );
};

export const BookmarkMoveModal: React.FC<{
  folders: ApiBookmarkFolderJSON[];
  includeUnsorted: boolean;
  onMove: (targetId: string) => void;
  onClose: () => void;
}> = ({ folders, includeUnsorted, onMove, onClose }) => {
  const intl = useIntl();
  const formId = useId();
  const [picked, setPicked] = useState<string>();

  const targets: MoveTarget[] = [
    ...(includeUnsorted
      ? [
          {
            id: UNSORTED_FOLDER_ID,
            name: intl.formatMessage(messages.unsorted),
          },
        ]
      : []),
    ...folders.map(({ id, name }) => ({ id, name })),
  ];

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!picked) return;
      onClose();
      onMove(picked);
    },
    [picked, onClose, onMove],
  );

  return (
    <ModalShell
      className='bookmark-move-modal'
      onClose={onClose}
      title={
        <FormattedMessage
          id='bookmarks.move.title'
          defaultMessage='Move bookmarks to which folder?'
        />
      }
      footer={
        <ModalFooter>
          <ModalButton type='submit' form={formId} disabled={!picked}>
            {intl.formatMessage(messages.move)}
          </ModalButton>
        </ModalFooter>
      }
    >
      <form id={formId} onSubmit={handleSubmit}>
        {targets.length === 0 ? (
          <p className='lw-modal__empty'>
            <FormattedMessage
              id='bookmarks.select.no_folders'
              defaultMessage='Create a folder first.'
            />
          </p>
        ) : (
          <div className='bookmark-move-modal__list' role='radiogroup'>
            {targets.map((target) => (
              <TargetOption
                key={target.id}
                target={target}
                checked={picked === target.id}
                onPick={setPicked}
              />
            ))}
          </div>
        )}
      </form>
    </ModalShell>
  );
};

// eslint-disable-next-line import/no-default-export
export default BookmarkMoveModal;
