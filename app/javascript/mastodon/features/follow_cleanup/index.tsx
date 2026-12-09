import { useCallback, useRef } from 'react';

import { useIntl } from 'react-intl';

import { Helmet } from 'react-helmet';
import { useLocation } from 'react-router-dom';

import PersonRemoveIcon from '@/material-icons/400-24px/person_remove.svg?react';
import type {
  FollowCleanupFilter,
  FollowCleanupOperation,
} from 'mastodon/api_types/follow_cleanup';
import { Column } from 'mastodon/components/column';
import type { ColumnRef } from 'mastodon/components/column';
import { ColumnHeader } from 'mastodon/components/column_header';
import { useAppHistory } from 'mastodon/components/router';

import { FollowCleanupActionBar } from './components/action_bar';
import { FollowCleanupList } from './components/list';
import { FollowCleanupTabs } from './components/tabs';
import { FollowCleanupToolbar } from './components/toolbar';
import { OPERATIONS_BY_FILTER, filterFromSearch } from './logic';
import { messages } from './messages';
import { useCleanupActions } from './use_cleanup_actions';
import { useFollowCleanup } from './use_follow_cleanup';
import { useSelection } from './use_selection';

const useFilterFromLocation = () => {
  const history = useAppHistory();
  const location = useLocation();
  const filter = filterFromSearch(location.search);

  const selectFilter = useCallback(
    (next: FollowCleanupFilter) => {
      if (next === filter) return;
      history.replace({ pathname: location.pathname, search: `?tab=${next}` });
    },
    [filter, history, location.pathname],
  );

  return [filter, selectFilter] as const;
};

const FollowCleanup: React.FC<{ multiColumn: boolean }> = ({ multiColumn }) => {
  const intl = useIntl();
  const columnRef = useRef<ColumnRef>(null);
  const [filter, selectFilter] = useFilterFromLocation();
  const { accounts, counts, truncated, loadState, busy, apply, reload } =
    useFollowCleanup(filter);
  const selection = useSelection(filter, accounts);
  const requestAction = useCleanupActions({
    apply,
    onFinished: selection.settle,
  });
  const { selectedIds } = selection;

  const handleAction = useCallback(
    (operation: FollowCleanupOperation) => {
      requestAction(operation, selectedIds);
    },
    [requestAction, selectedIds],
  );

  const handleHeaderClick = useCallback(() => {
    columnRef.current?.scrollTop();
  }, []);

  const handleRetry = useCallback(() => {
    void reload();
  }, [reload]);

  const title = intl.formatMessage(messages.title);

  return (
    <Column bindToDocument={!multiColumn} ref={columnRef} label={title}>
      <ColumnHeader
        icon='user-minus'
        iconComponent={PersonRemoveIcon}
        title={title}
        onClick={handleHeaderClick}
        multiColumn={multiColumn}
        showBackButton
        appendContent={
          <FollowCleanupTabs
            filter={filter}
            counts={counts}
            onSelect={selectFilter}
            busy={busy}
          />
        }
      />

      <FollowCleanupList
        filter={filter}
        visibleIds={selection.visibleIds}
        loadedCount={accounts.length}
        selection={selection.selection}
        loading={loadState === 'loading'}
        failed={loadState === 'error'}
        truncated={truncated}
        searching={selection.query.trim().length > 0}
        busy={busy}
        multiColumn={multiColumn}
        onToggle={selection.toggle}
        onRetry={handleRetry}
        toolbar={
          <FollowCleanupToolbar
            filter={filter}
            query={selection.query}
            onQueryChange={selection.setQuery}
            visibleCount={selection.visibleIds.length}
            allSelected={selection.allSelected}
            someSelected={selection.someSelected}
            disabled={busy}
            onToggleAll={selection.toggleAll}
          />
        }
      />

      <FollowCleanupActionBar
        selectedCount={selectedIds.length}
        operations={OPERATIONS_BY_FILTER[filter]}
        busy={busy}
        onAction={handleAction}
      />

      <Helmet>
        <title>{title}</title>
        <meta name='robots' content='noindex' />
      </Helmet>
    </Column>
  );
};

// eslint-disable-next-line import/no-default-export
export default FollowCleanup;
