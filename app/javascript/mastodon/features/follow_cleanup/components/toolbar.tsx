import { useCallback, useEffect, useRef } from 'react';

import { FormattedMessage, useIntl } from 'react-intl';

import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import SearchIcon from '@/styles/bird-theme-svg/search.svg?react';
import type { FollowCleanupFilter } from 'mastodon/api_types/follow_cleanup';
import { Icon } from 'mastodon/components/icon';

import { hintMessages, messages } from '../messages';

const SearchBox: React.FC<{
  value: string;
  onChange: (value: string) => void;
}> = ({ value, onChange }) => {
  const intl = useIntl();

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(e.target.value);
    },
    [onChange],
  );

  const handleClear = useCallback(() => {
    onChange('');
  }, [onChange]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key !== 'Escape' || !value) return;

      e.preventDefault();
      e.stopPropagation();
      onChange('');
    },
    [value, onChange],
  );

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
  }, []);

  return (
    <form
      role='search'
      className='bookmark-search follow-cleanup-toolbar__search'
      onSubmit={handleSubmit}
    >
      <Icon
        id='follow-cleanup-search'
        icon={SearchIcon}
        className='bookmark-search__icon'
      />
      <input
        type='text'
        className='bookmark-search__input'
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        placeholder={intl.formatMessage(messages.searchPlaceholder)}
        aria-label={intl.formatMessage(messages.searchLabel)}
        autoComplete='off'
        autoCapitalize='off'
        spellCheck={false}
        enterKeyHint='search'
      />
      {value && (
        <button
          type='button'
          className='bookmark-search__clear'
          onClick={handleClear}
          title={intl.formatMessage(messages.searchClear)}
          aria-label={intl.formatMessage(messages.searchClear)}
        >
          <Icon id='follow-cleanup-search-clear' icon={CloseIcon} />
        </button>
      )}
    </form>
  );
};

const SelectAllRow: React.FC<{
  total: number;
  checked: boolean;
  indeterminate: boolean;
  disabled: boolean;
  onToggle: () => void;
}> = ({ total, checked, indeterminate, disabled, onToggle }) => {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <label className='follow-cleanup-toolbar__select-all'>
      <input
        ref={ref}
        type='checkbox'
        className='follow-cleanup-row__checkbox'
        checked={checked}
        disabled={disabled}
        onChange={onToggle}
      />
      <span className='follow-cleanup-toolbar__select-all-label'>
        <FormattedMessage
          id='follow_cleanup.select_all'
          defaultMessage='Select all'
        />
      </span>
      <span className='follow-cleanup-toolbar__total'>
        <FormattedMessage
          id='follow_cleanup.total'
          defaultMessage='{count, plural, one {# account} other {# accounts}}'
          values={{ count: total }}
        />
      </span>
    </label>
  );
};

export const FollowCleanupToolbar: React.FC<{
  filter: FollowCleanupFilter;
  query: string;
  onQueryChange: (value: string) => void;
  visibleCount: number;
  allSelected: boolean;
  someSelected: boolean;
  disabled: boolean;
  onToggleAll: () => void;
}> = ({
  filter,
  query,
  onQueryChange,
  visibleCount,
  allSelected,
  someSelected,
  disabled,
  onToggleAll,
}) => {
  const intl = useIntl();

  return (
    <div className='follow-cleanup-toolbar'>
      <p className='follow-cleanup-toolbar__hint'>
        {intl.formatMessage(hintMessages[filter])}
      </p>

      <SearchBox value={query} onChange={onQueryChange} />

      <SelectAllRow
        total={visibleCount}
        checked={allSelected}
        indeterminate={someSelected && !allSelected}
        disabled={disabled || visibleCount === 0}
        onToggle={onToggleAll}
      />
    </div>
  );
};
