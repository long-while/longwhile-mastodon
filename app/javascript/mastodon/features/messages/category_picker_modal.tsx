import { useCallback, useId, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';

import { isFulfilled } from '@reduxjs/toolkit';

import { setDmRoomCategory } from 'mastodon/actions/dm_rooms';
import type { ApiDmRoomCategoryJSON } from 'mastodon/api_types/dm_rooms';
import {
  ModalButton,
  ModalFooter,
  ModalShell,
} from 'mastodon/components/modal_shell';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { CategoryLoadError } from './components/category_load_error';
import { NewCategoryForm } from './components/new_category_form';
import { selectDmRoom } from './selectors';
import { resolveCategoryFilter } from './util/room_categories';
import { useRoomCategories } from './util/use_room_categories';

const messages = defineMessages({
  none: { id: 'messages.categories.none', defaultMessage: 'No category' },
  save: { id: 'messages.categories.save', defaultMessage: 'Save' },
});

const CategoryOption: React.FC<{
  name: string;
  value: string | null;
  label: string;
  checked: boolean;
  onPick: (value: string | null) => void;
}> = ({ name, value, label, checked, onPick }) => {
  const handleChange = useCallback(() => {
    onPick(value);
  }, [onPick, value]);

  return (
    <label
      className={classNames('dm-category-modal__option', {
        'dm-category-modal__option--checked': checked,
      })}
    >
      <input
        type='radio'
        name={name}
        className='dm-category-modal__radio'
        checked={checked}
        onChange={handleChange}
      />
      <span className='dm-category-modal__name'>{label}</span>
    </label>
  );
};

export const DmCategoryPickerModal: React.FC<{
  roomId: string;
  onClose: () => void;
}> = ({ roomId, onClose }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const formId = useId();
  const radioName = useId();
  const room = useAppSelector((state) => selectDmRoom(state, roomId));
  const { categories, loaded, failed, reload } = useRoomCategories();
  const [picked, setPicked] = useState<string | null>(
    room?.category_id ?? null,
  );
  const [saving, setSaving] = useState(false);

  const selected = loaded ? resolveCategoryFilter(picked, categories) : picked;
  const current = room?.category_id ?? null;

  const handleCreate = useCallback((category: ApiDmRoomCategoryJSON) => {
    setPicked(category.id);
  }, []);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (saving) return;

      if (selected === current) {
        onClose();
        return;
      }

      setSaving(true);
      void dispatch(setDmRoomCategory({ roomId, categoryId: selected })).then(
        (result) => {
          setSaving(false);
          if (isFulfilled(result)) onClose();
          return result;
        },
      );
    },
    [current, dispatch, onClose, roomId, saving, selected],
  );

  return (
    <ModalShell
      className='dm-category-modal'
      onClose={onClose}
      title={
        <FormattedMessage
          id='messages.categories.picker_title'
          defaultMessage='Set category'
        />
      }
      footer={
        <ModalFooter>
          <ModalButton
            type='submit'
            form={formId}
            disabled={saving || !room || !loaded}
          >
            {intl.formatMessage(messages.save)}
          </ModalButton>
        </ModalFooter>
      }
    >
      <p className='lw-modal__hint'>
        <FormattedMessage
          id='messages.categories.private_hint'
          defaultMessage='Only you can see your categories.'
        />
      </p>

      {failed && <CategoryLoadError onRetry={reload} />}

      <form id={formId} onSubmit={handleSubmit}>
        <div className='dm-category-modal__list' role='radiogroup'>
          <CategoryOption
            name={radioName}
            value={null}
            label={intl.formatMessage(messages.none)}
            checked={selected === null}
            onPick={setPicked}
          />

          {categories.map((category) => (
            <CategoryOption
              key={category.id}
              name={radioName}
              value={category.id}
              label={category.name}
              checked={selected === category.id}
              onPick={setPicked}
            />
          ))}
        </div>
      </form>

      <NewCategoryForm categories={categories} onCreate={handleCreate} />
    </ModalShell>
  );
};

// eslint-disable-next-line import/no-default-export
export default DmCategoryPickerModal;
