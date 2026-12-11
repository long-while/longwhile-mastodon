import { useCallback, useRef } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { deleteDmRoomCategory } from 'mastodon/actions/dm_rooms';
import { openModal } from 'mastodon/actions/modal';
import type { ApiDmRoomCategoryJSON } from 'mastodon/api_types/dm_rooms';
import { ModalShell } from 'mastodon/components/modal_shell';
import { useAppDispatch } from 'mastodon/store';

import { CategoryLoadError } from './components/category_load_error';
import { CategoryRow } from './components/category_row';
import { NewCategoryForm } from './components/new_category_form';
import { useRoomCategories } from './util/use_room_categories';

const messages = defineMessages({
  deleteTitle: {
    id: 'messages.categories.delete_confirm.title',
    defaultMessage: 'Delete this category?',
  },
  deleteMessage: {
    id: 'messages.categories.delete_confirm.message',
    defaultMessage:
      'The category "{name}" will be deleted. The conversations in it are kept and just lose the category.',
  },
  deleteConfirm: {
    id: 'messages.categories.delete_confirm.confirm',
    defaultMessage: 'Delete',
  },
});

const useDeleteCategory = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();

  const deletingRef = useRef(new Set<string>());

  return useCallback(
    (category: ApiDmRoomCategoryJSON) => {
      dispatch(
        openModal({
          modalType: 'CONFIRM',
          modalProps: {
            title: intl.formatMessage(messages.deleteTitle),
            message: intl.formatMessage(messages.deleteMessage, {
              name: category.name,
            }),
            confirm: intl.formatMessage(messages.deleteConfirm),
            onConfirm: () => {
              if (deletingRef.current.has(category.id)) return;

              deletingRef.current.add(category.id);

              dispatch(deleteDmRoomCategory({ id: category.id }))
                .finally(() => {
                  deletingRef.current.delete(category.id);
                })
                .catch(() => undefined);
            },
          },
        }),
      );
    },
    [dispatch, intl],
  );
};

export const DmCategoryManagerModal: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const { categories, loaded, failed, reload } = useRoomCategories();
  const handleDelete = useDeleteCategory();

  return (
    <ModalShell
      className='dm-category-modal'
      onClose={onClose}
      title={
        <FormattedMessage
          id='messages.categories.manager_title'
          defaultMessage='Categories'
        />
      }
    >
      <p className='lw-modal__hint'>
        <FormattedMessage
          id='messages.categories.private_hint'
          defaultMessage='Only you can see your categories.'
        />
      </p>

      {failed && <CategoryLoadError onRetry={reload} />}

      <NewCategoryForm categories={categories} />

      {loaded && categories.length === 0 ? (
        <p className='lw-modal__empty'>
          <FormattedMessage
            id='messages.categories.empty'
            defaultMessage='No categories yet. Type a name to make your first one.'
          />
        </p>
      ) : (
        <div className='dm-category-modal__rows'>
          {categories.map((category) => (
            <CategoryRow
              key={category.id}
              category={category}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}
    </ModalShell>
  );
};

// eslint-disable-next-line import/no-default-export
export default DmCategoryManagerModal;
