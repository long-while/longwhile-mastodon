import { useCallback } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import classNames from 'classnames';

import type { ApiDmRoomCategoryJSON } from 'mastodon/api_types/dm_rooms';

const messages = defineMessages({
  label: { id: 'messages.categories.label', defaultMessage: 'Categories' },
  all: { id: 'messages.categories.all', defaultMessage: 'All' },
  add: { id: 'messages.categories.add', defaultMessage: 'Add folder +' },
  manage: {
    id: 'messages.categories.manage',
    defaultMessage: 'Manage categories',
  },
  editFolders: {
    id: 'messages.categories.edit_folders',
    defaultMessage: 'Edit folders',
  },
  edit: { id: 'messages.categories.select.toggle', defaultMessage: 'Edit' },
  done: { id: 'messages.categories.select.done', defaultMessage: 'Done' },
});

const CategoryChip: React.FC<{
  id: string | null;
  label: string;
  active: boolean;
  onSelect: (id: string | null) => void;
}> = ({ id, label, active, onSelect }) => {
  const handleClick = useCallback(() => {
    onSelect(id);
  }, [id, onSelect]);

  return (
    <button
      type='button'
      className={classNames('dm-room-categories__chip', {
        'dm-room-categories__chip--active': active,
      })}
      aria-pressed={active}
      onClick={handleClick}
    >
      {label}
    </button>
  );
};

interface RoomCategoryTabsProps {
  categories: ApiDmRoomCategoryJSON[];
  activeId: string | null;
  onSelect: (id: string | null) => void;
  onManage: () => void;
  selecting: boolean;
  canEdit: boolean;
  onChangeSelecting: (selecting: boolean) => void;
}

export const RoomCategoryTabs: React.FC<RoomCategoryTabsProps> = ({
  categories,
  activeId,
  onSelect,
  onManage,
  selecting,
  canEdit,
  onChangeSelecting,
}) => {
  const intl = useIntl();
  const hasCategories = categories.length > 0;

  const handleToggleEditing = useCallback(() => {
    onChangeSelecting(!selecting);
  }, [onChangeSelecting, selecting]);

  return (
    <div className='dm-room-categories'>
      <div
        className='dm-room-categories__list'
        role='group'
        aria-label={intl.formatMessage(messages.label)}
        data-swipe-ignore=''
      >
        {selecting && (
          <button
            type='button'
            className='dm-room-categories__chip dm-room-categories__chip--manage'
            onClick={onManage}
          >
            {intl.formatMessage(messages.editFolders)}
          </button>
        )}

        {hasCategories && (
          <CategoryChip
            id={null}
            label={intl.formatMessage(messages.all)}
            active={activeId === null}
            onSelect={onSelect}
          />
        )}

        {categories.map((category) => (
          <CategoryChip
            key={category.id}
            id={category.id}
            label={category.name}
            active={activeId === category.id}
            onSelect={onSelect}
          />
        ))}

        {!selecting && (
          <button
            type='button'
            className='dm-room-categories__chip dm-room-categories__chip--add'
            title={intl.formatMessage(messages.manage)}
            onClick={onManage}
          >
            {intl.formatMessage(messages.add)}
          </button>
        )}
      </div>

      {(selecting || canEdit) && (
        <button
          type='button'
          className={classNames(
            'dm-room-categories__chip',
            'dm-room-categories__edit',
            { 'dm-room-categories__chip--active': selecting },
          )}
          onClick={handleToggleEditing}
        >
          {intl.formatMessage(selecting ? messages.done : messages.edit)}
        </button>
      )}
    </div>
  );
};
