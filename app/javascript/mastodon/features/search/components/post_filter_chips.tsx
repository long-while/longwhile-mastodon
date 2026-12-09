import { useCallback } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';

import { STATUS_SEARCH_FILTERS } from 'mastodon/api/status_search';
import type { StatusSearchFilter } from 'mastodon/api/status_search';

const messages = defineMessages({
  label: { id: 'search_results.post_filter', defaultMessage: 'Post type' },
});

const FILTER_LABELS: Record<StatusSearchFilter, React.ReactNode> = {
  all: <FormattedMessage id='status_search.filter.all' defaultMessage='All' />,
  mentions: (
    <FormattedMessage
      id='status_search.filter.mentions'
      defaultMessage='Mentions'
    />
  ),
  direct: (
    <FormattedMessage id='status_search.filter.direct' defaultMessage='DMs' />
  ),
  mine: (
    <FormattedMessage
      id='status_search.filter.mine'
      defaultMessage='My posts'
    />
  ),
};

const Chip: React.FC<{
  value: StatusSearchFilter;
  active: boolean;
  onSelect: (filter: StatusSearchFilter) => void;
}> = ({ value, active, onSelect }) => {
  const handleClick = useCallback(() => {
    onSelect(value);
  }, [onSelect, value]);

  return (
    <button
      type='button'
      className={classNames('bookmark-filter-bar__chip', {
        'bookmark-filter-bar__chip--active': active,
      })}
      aria-pressed={active}
      onClick={handleClick}
    >
      {FILTER_LABELS[value]}
    </button>
  );
};

export const PostFilterChips: React.FC<{
  filter: StatusSearchFilter;
  onChange: (filter: StatusSearchFilter) => void;
}> = ({ filter, onChange }) => {
  const intl = useIntl();

  return (
    <div
      className='search-page__filters bookmark-filter-bar__chips'
      role='group'
      aria-label={intl.formatMessage(messages.label)}
    >
      {STATUS_SEARCH_FILTERS.map((item) => (
        <Chip
          key={item}
          value={item}
          active={item === filter}
          onSelect={onChange}
        />
      ))}
    </div>
  );
};
