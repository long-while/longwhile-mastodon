import { useCallback, useState } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import { isFulfilled } from '@reduxjs/toolkit';

import { createDmRoomCategory } from 'mastodon/actions/dm_rooms';
import type { ApiDmRoomCategoryJSON } from 'mastodon/api_types/dm_rooms';
import { ModalButton } from 'mastodon/components/modal_shell';
import { useAppDispatch } from 'mastodon/store';

import {
  CATEGORIES_PER_ACCOUNT,
  CATEGORY_NAME_MAX,
  hasCategoryNamed,
} from '../util/room_categories';

const messages = defineMessages({
  placeholder: {
    id: 'messages.categories.new_placeholder',
    defaultMessage: 'New category name',
  },
  create: { id: 'messages.categories.create', defaultMessage: 'Add' },
  limit: {
    id: 'messages.categories.limit',
    defaultMessage: 'You can have up to {limit} categories.',
  },
  duplicate: {
    id: 'messages.categories.duplicate',
    defaultMessage: 'You already have a category with that name.',
  },
});

export const NewCategoryForm: React.FC<{
  categories: ApiDmRoomCategoryJSON[];
  onCreate?: (category: ApiDmRoomCategoryJSON) => void;
}> = ({ categories, onCreate }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const trimmed = name.trim();
  const duplicate = trimmed !== '' && hasCategoryNamed(categories, trimmed);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setName(e.target.value);
  }, []);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!trimmed || busy || duplicate) return;

      setBusy(true);
      void dispatch(createDmRoomCategory({ name: trimmed })).then((result) => {
        setBusy(false);
        if (isFulfilled(result)) {
          setName('');
          onCreate?.(result.payload);
        }
        return result;
      });
    },
    [busy, dispatch, duplicate, onCreate, trimmed],
  );

  if (categories.length >= CATEGORIES_PER_ACCOUNT) {
    return (
      <p className='lw-modal__hint'>
        {intl.formatMessage(messages.limit, { limit: CATEGORIES_PER_ACCOUNT })}
      </p>
    );
  }

  return (
    <form className='dm-category-modal__new' onSubmit={handleSubmit}>
      <div className='dm-category-modal__new__row'>
        <input
          type='text'
          className='lw-modal__input'
          value={name}
          onChange={handleChange}
          maxLength={CATEGORY_NAME_MAX}
          disabled={busy}
          aria-label={intl.formatMessage(messages.placeholder)}
          aria-invalid={duplicate}
          placeholder={intl.formatMessage(messages.placeholder)}
        />

        <ModalButton type='submit' disabled={busy || !trimmed || duplicate}>
          {intl.formatMessage(messages.create)}
        </ModalButton>
      </div>

      {duplicate && (
        <p className='lw-modal__hint' role='alert'>
          {intl.formatMessage(messages.duplicate)}
        </p>
      )}
    </form>
  );
};
