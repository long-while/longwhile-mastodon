import { useCallback, useEffect, useRef, useState } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import { isFulfilled } from '@reduxjs/toolkit';

import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import PencilIcon from '@/styles/bird-theme-svg/pencil.svg?react';
import TrashIcon from '@/styles/bird-theme-svg/trash.svg?react';
import { renameDmRoomCategory } from 'mastodon/actions/dm_rooms';
import type { ApiDmRoomCategoryJSON } from 'mastodon/api_types/dm_rooms';
import { IconButton } from 'mastodon/components/icon_button';
import { ModalButton } from 'mastodon/components/modal_shell';
import { useAppDispatch } from 'mastodon/store';

import { CATEGORY_NAME_MAX } from '../util/room_categories';

const messages = defineMessages({
  save: { id: 'messages.categories.save', defaultMessage: 'Save' },
  cancel: { id: 'messages.categories.cancel', defaultMessage: 'Cancel' },
  nameLabel: {
    id: 'messages.categories.name_label',
    defaultMessage: 'Category name',
  },
  renameNamed: {
    id: 'messages.categories.rename_named',
    defaultMessage: 'Rename "{name}"',
  },
  deleteNamed: {
    id: 'messages.categories.delete_named',
    defaultMessage: 'Delete "{name}"',
  },
});

const RenameForm: React.FC<{
  category: ApiDmRoomCategoryJSON;
  onDone: () => void;
}> = ({ category, onDone }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const [name, setName] = useState(category.name);
  const [busy, setBusy] = useState(false);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setName(e.target.value);
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onDone();
    },
    [onDone],
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = name.trim();
      if (busy) return;

      if (!trimmed || trimmed === category.name) {
        onDone();
        return;
      }

      setBusy(true);
      void dispatch(
        renameDmRoomCategory({ id: category.id, name: trimmed }),
      ).then((result) => {
        setBusy(false);
        if (isFulfilled(result)) onDone();
        return result;
      });
    },
    [busy, category, dispatch, name, onDone],
  );

  return (
    <form className='dm-category-modal__row' onSubmit={handleSubmit}>
      <input
        type='text'
        className='lw-modal__input'
        value={name}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        maxLength={CATEGORY_NAME_MAX}
        disabled={busy}
        aria-label={intl.formatMessage(messages.nameLabel)}
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
      />
      <ModalButton type='submit' disabled={busy}>
        {intl.formatMessage(messages.save)}
      </ModalButton>
      <IconButton
        icon='times'
        iconComponent={CloseIcon}
        title={intl.formatMessage(messages.cancel)}
        onClick={onDone}
      />
    </form>
  );
};

export const CategoryRow: React.FC<{
  category: ApiDmRoomCategoryJSON;
  onDelete: (category: ApiDmRoomCategoryJSON) => void;
}> = ({ category, onDelete }) => {
  const intl = useIntl();
  const [editing, setEditing] = useState(false);
  const renameRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const name = { name: category.name };

  useEffect(() => {
    if (editing || !restoreFocus.current) return;
    restoreFocus.current = false;
    renameRef.current?.focus();
  }, [editing]);

  const startEditing = useCallback(() => {
    setEditing(true);
  }, []);

  const stopEditing = useCallback(() => {
    restoreFocus.current = true;
    setEditing(false);
  }, []);

  const handleDelete = useCallback(() => {
    onDelete(category);
  }, [category, onDelete]);

  if (editing) {
    return <RenameForm category={category} onDone={stopEditing} />;
  }

  return (
    <div className='dm-category-modal__row'>
      <span className='dm-category-modal__name'>{category.name}</span>
      <IconButton
        ref={renameRef}
        icon='pencil'
        iconComponent={PencilIcon}
        title={intl.formatMessage(messages.renameNamed, name)}
        onClick={startEditing}
      />
      <IconButton
        icon='trash'
        iconComponent={TrashIcon}
        title={intl.formatMessage(messages.deleteNamed, name)}
        onClick={handleDelete}
      />
    </div>
  );
};
