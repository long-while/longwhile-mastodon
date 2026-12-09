import { useCallback, useId, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';

import type { ApiDmRoomCategoryJSON } from 'mastodon/api_types/dm_rooms';
import {
  ModalButton,
  ModalFooter,
  ModalShell,
} from 'mastodon/components/modal_shell';

import { CategoryLoadError } from './components/category_load_error';
import { NewCategoryForm } from './components/new_category_form';
import { useRoomCategories } from './util/use_room_categories';

const messages = defineMessages({
  move: { id: 'messages.categories.move_confirm', defaultMessage: 'Move' },
});

const TargetOption: React.FC<{
  name: string;
  category: ApiDmRoomCategoryJSON;
  checked: boolean;
  onPick: (id: string) => void;
}> = ({ name, category, checked, onPick }) => {
  const handleChange = useCallback(() => {
    onPick(category.id);
  }, [onPick, category.id]);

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
      <span className='dm-category-modal__name'>{category.name}</span>
    </label>
  );
};

export const DmCategoryMoveModal: React.FC<{
  count: number;
  excludeId?: string | null;
  onMove: (categoryId: string) => void;
  onClose: () => void;
}> = ({ count, excludeId = null, onMove, onClose }) => {
  const intl = useIntl();
  const formId = useId();
  const radioName = useId();
  const { categories, loaded, failed, reload } = useRoomCategories();
  const [picked, setPicked] = useState<string | null>(null);

  const targets = categories.filter((category) => category.id !== excludeId);
  const selected = targets.some((category) => category.id === picked)
    ? picked
    : null;

  const handleCreate = useCallback((category: ApiDmRoomCategoryJSON) => {
    setPicked(category.id);
  }, []);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!selected) return;
      onClose();
      onMove(selected);
    },
    [selected, onClose, onMove],
  );

  return (
    <ModalShell
      className='dm-category-modal'
      onClose={onClose}
      title={
        <FormattedMessage
          id='messages.categories.move_title'
          defaultMessage='Move {count, plural, one {# conversation} other {# conversations}} to which folder?'
          values={{ count }}
        />
      }
      footer={
        <ModalFooter>
          <ModalButton type='submit' form={formId} disabled={!selected}>
            {intl.formatMessage(messages.move)}
          </ModalButton>
        </ModalFooter>
      }
    >
      {failed && <CategoryLoadError onRetry={reload} />}

      <form id={formId} onSubmit={handleSubmit}>
        {loaded && targets.length === 0 ? (
          <p className='lw-modal__empty'>
            <FormattedMessage
              id='messages.categories.move_empty'
              defaultMessage='No other folder yet. Create one below.'
            />
          </p>
        ) : (
          <div className='dm-category-modal__list' role='radiogroup'>
            {targets.map((category) => (
              <TargetOption
                key={category.id}
                name={radioName}
                category={category}
                checked={selected === category.id}
                onPick={setPicked}
              />
            ))}
          </div>
        )}
      </form>

      <NewCategoryForm categories={categories} onCreate={handleCreate} />
    </ModalShell>
  );
};

// eslint-disable-next-line import/no-default-export
export default DmCategoryMoveModal;
