import { FormattedMessage, useIntl } from 'react-intl';

import type { FollowCleanupFilter } from 'mastodon/api_types/follow_cleanup';
import { Button } from 'mastodon/components/button';
import ScrollableList from 'mastodon/components/scrollable_list';

import type { Selection } from '../logic';
import { emptyMessages } from '../messages';

import { FollowCleanupRow } from './account_row';

const EmptyMessage: React.FC<{
  filter: FollowCleanupFilter;
  failed: boolean;
  searching: boolean;
  onRetry: () => void;
}> = ({ filter, failed, searching, onRetry }) => {
  const intl = useIntl();

  if (failed) {
    return (
      <div className='follow-cleanup-empty'>
        <FormattedMessage
          id='follow_cleanup.load_error'
          defaultMessage="Couldn't load the list."
        />
        <Button onClick={onRetry} secondary>
          <FormattedMessage
            id='follow_cleanup.retry'
            defaultMessage='Try again'
          />
        </Button>
      </div>
    );
  }

  if (searching) {
    return (
      <FormattedMessage
        id='follow_cleanup.empty.search'
        defaultMessage='No accounts match your search.'
      />
    );
  }

  return <>{intl.formatMessage(emptyMessages[filter])}</>;
};

const TruncatedNotice: React.FC<{ shown: number }> = ({ shown }) => (
  <p className='follow-cleanup-truncated'>
    <FormattedMessage
      id='follow_cleanup.truncated'
      defaultMessage='Showing the {count} most recent accounts. Clean these up to see the rest.'
      values={{ count: shown }}
    />
  </p>
);

export const FollowCleanupList: React.FC<{
  filter: FollowCleanupFilter;
  visibleIds: readonly string[];
  loadedCount: number;
  selection: Selection;
  loading: boolean;
  failed: boolean;
  truncated: boolean;
  searching: boolean;
  busy: boolean;
  toolbar: React.ReactNode;
  multiColumn: boolean;
  onToggle: (accountId: string) => void;
  onRetry: () => void;
}> = ({
  filter,
  visibleIds,
  loadedCount,
  selection,
  loading,
  failed,
  truncated,
  searching,
  busy,
  toolbar,
  multiColumn,
  onToggle,
  onRetry,
}) => (
  <ScrollableList
    scrollKey='follow_cleanup'
    className='follow-cleanup-list'
    isLoading={loading}
    showLoading={loading && loadedCount === 0}
    hasMore={false}
    prepend={toolbar}
    alwaysPrepend
    append={truncated ? <TruncatedNotice shown={loadedCount} /> : null}
    emptyMessage={
      <EmptyMessage
        filter={filter}
        failed={failed}
        searching={searching && loadedCount > 0}
        onRetry={onRetry}
      />
    }
    bindToDocument={!multiColumn}
  >
    {visibleIds.map((id) => (
      <FollowCleanupRow
        key={id}
        accountId={id}
        checked={selection.has(id)}
        disabled={busy}
        onToggle={onToggle}
      />
    ))}
  </ScrollableList>
);
