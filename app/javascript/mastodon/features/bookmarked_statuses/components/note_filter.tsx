import { useCallback, useMemo } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import classNames from 'classnames';

import ExpandMoreIcon from '@/material-icons/400-24px/expand_more.svg?react';
import type { BookmarkNoteFilter } from 'mastodon/api_types/bookmark_folders';
import { Dropdown } from 'mastodon/components/dropdown_menu';
import { Icon } from 'mastodon/components/icon';

const messages = defineMessages({
  label: {
    id: 'bookmarks.filter.note_label',
    defaultMessage: 'Filter by note',
  },
  note: { id: 'bookmarks.filter.note', defaultMessage: 'Note' },
  any: { id: 'bookmarks.filter.note_any', defaultMessage: 'All' },
  with: { id: 'bookmarks.filter.with_note', defaultMessage: 'With note' },
  without: {
    id: 'bookmarks.filter.without_note',
    defaultMessage: 'Without note',
  },
});

interface NoteItem {
  value?: BookmarkNoteFilter;
}

const ITEMS: NoteItem[] = [{}, { value: 'with' }, { value: 'without' }];

export const NoteFilter: React.FC<{
  note?: BookmarkNoteFilter;
  onChange: (note: BookmarkNoteFilter | undefined) => void;
}> = ({ note, onChange }) => {
  const intl = useIntl();

  const labelOf = useCallback(
    (value?: BookmarkNoteFilter) =>
      intl.formatMessage(value ? messages[value] : messages.any),
    [intl],
  );

  const handleItemClick = useCallback(
    (item: NoteItem) => {
      onChange(item.value);
    },
    [onChange],
  );

  const renderItem = useCallback(
    (
      item: NoteItem,
      index: number,
      handlers: {
        onClick: React.MouseEventHandler;
        onKeyUp: React.KeyboardEventHandler;
      },
    ) => (
      <li
        key={item.value ?? 'any'}
        className={classNames('dropdown-menu__item', {
          'bookmark-note-filter__option--active': item.value === note,
        })}
      >
        <button
          type='button'
          data-index={index}
          aria-current={item.value === note ? 'true' : undefined}
          onClick={handlers.onClick}
          onKeyUp={handlers.onKeyUp}
        >
          {labelOf(item.value)}
        </button>
      </li>
    ),
    [note, labelOf],
  );

  const items = useMemo(() => ITEMS, []);

  return (
    <Dropdown<NoteItem>
      items={items}
      renderItem={renderItem}
      onItemClick={handleItemClick}
      forceDropdown
      title={intl.formatMessage(messages.label)}
    >
      <button
        type='button'
        className={classNames('bookmark-filter-bar__chip', {
          'bookmark-filter-bar__chip--active': !!note,
        })}
        aria-haspopup='true'
        title={intl.formatMessage(messages.label)}
      >
        {note ? labelOf(note) : intl.formatMessage(messages.note)}
        <Icon
          id='bookmark-note-chevron'
          icon={ExpandMoreIcon}
          className='bookmark-filter-bar__chevron'
        />
      </button>
    </Dropdown>
  );
};
