import { useCallback, useId, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { isFulfilled } from '@reduxjs/toolkit';

import {
  BOOKMARK_NOTE_MAX_LENGTH,
  setBookmarkNote,
} from 'mastodon/actions/bookmark_list';
import {
  ModalButton,
  ModalFooter,
  ModalShell,
} from 'mastodon/components/modal_shell';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

const messages = defineMessages({
  save: { id: 'bookmark_note.save', defaultMessage: 'Save' },
  remove: { id: 'bookmark_note.delete', defaultMessage: 'Delete note' },
  placeholder: {
    id: 'bookmark_note.placeholder',
    defaultMessage: 'Why did you save this post?',
  },
});

const useSaveNote = (statusId: string, onClose: () => void) => {
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = useCallback(
    (note: string) => {
      setBusy(true);
      setFailed(false);
      void dispatch(setBookmarkNote({ statusId, note, skipAlert: true })).then(
        (result) => {
          setBusy(false);
          if (isFulfilled(result)) {
            onClose();
          } else {
            setFailed(true);
          }
          return result;
        },
      );
    },
    [dispatch, statusId, onClose],
  );

  return { busy, failed, save };
};

export const BookmarkNoteModal: React.FC<{
  statusId: string;
  onClose: () => void;
}> = ({ statusId, onClose }) => {
  const intl = useIntl();
  const fieldId = useId();
  const formId = useId();
  const initial = useAppSelector(
    (state) => state.bookmarkDetails[statusId]?.note ?? '',
  );
  const [note, setNote] = useState(initial);
  const { busy, failed, save } = useSaveNote(statusId, onClose);
  const trimmed = note.trim();
  const tooLong = note.length > BOOKMARK_NOTE_MAX_LENGTH;
  const canSave = !busy && !tooLong && trimmed !== initial;

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setNote(e.target.value);
    },
    [],
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (canSave) save(trimmed);
    },
    [canSave, save, trimmed],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      if (canSave) save(trimmed);
    },
    [canSave, save, trimmed],
  );

  const handleDelete = useCallback(() => {
    if (!busy) save('');
  }, [busy, save]);

  return (
    <ModalShell
      className='bookmark-note-modal'
      onClose={onClose}
      titleFor={fieldId}
      title={
        initial ? (
          <FormattedMessage
            id='bookmark_note.edit'
            defaultMessage='Edit note'
          />
        ) : (
          <FormattedMessage id='bookmark_note.add' defaultMessage='Add note' />
        )
      }
      footer={
        <ModalFooter
          aside={
            initial && (
              <ModalButton
                variant='danger-text'
                disabled={busy}
                onClick={handleDelete}
              >
                {intl.formatMessage(messages.remove)}
              </ModalButton>
            )
          }
        >
          <ModalButton type='submit' form={formId} disabled={!canSave}>
            {intl.formatMessage(messages.save)}
          </ModalButton>
        </ModalFooter>
      }
    >
      <form
        id={formId}
        className='bookmark-note-modal__form'
        onSubmit={handleSubmit}
      >
        <textarea
          id={fieldId}
          className='bookmark-note-modal__field'
          value={note}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          maxLength={BOOKMARK_NOTE_MAX_LENGTH}
          rows={5}
          placeholder={intl.formatMessage(messages.placeholder)}
          aria-describedby={`${fieldId}-count`}
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
        />

        <div className='bookmark-note-modal__meta'>
          {failed && (
            <span role='alert' className='bookmark-note-modal__error'>
              <FormattedMessage
                id='bookmark_note.save_error'
                defaultMessage='Could not save the note. Please try again.'
              />
            </span>
          )}

          <span id={`${fieldId}-count`} className='bookmark-note-modal__count'>
            {note.length}/{BOOKMARK_NOTE_MAX_LENGTH}
          </span>
        </div>
      </form>
    </ModalShell>
  );
};

// eslint-disable-next-line import/no-default-export
export default BookmarkNoteModal;
