import { useCallback, useEffect, useMemo, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';
import { useHistory, useRouteMatch } from 'react-router-dom';

import AddIcon from '@/styles/bird-theme-svg/message-plus.svg?react';
import SearchIcon from '@/styles/bird-theme-svg/search.svg?react';
import { showAlert } from 'mastodon/actions/alerts';
import { fetchDmRooms, markDmRoomRead } from 'mastodon/actions/dm_rooms';
import { openModal } from 'mastodon/actions/modal';
import { Icon } from 'mastodon/components/icon';
import ScrollableList from 'mastodon/components/scrollable_list';
import { MobileMenuAvatarButton } from 'mastodon/features/ui/components/mobile_menu_avatar_button';
import { me } from 'mastodon/initial_state';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { selectDmDrafts, selectDmRooms } from '../selectors';
import {
  categoryNameOf,
  filterRoomsByCategory,
  resolveCategoryFilter,
} from '../util/room_categories';
import { useRoomCategories } from '../util/use_room_categories';
import { useRoomSelection } from '../util/use_room_selection';

import { RoomCategoryTabs } from './room_category_tabs';
import { RoomFilterMenu } from './room_filter_menu';
import type { RoomFilter } from './room_filter_menu';
import { RoomListItem } from './room_list_item';
import { RoomSelectActions } from './room_select_actions';

const messages = defineMessages({
  title: { id: 'column.messages', defaultMessage: 'Messages' },
  compose: { id: 'messages.new.title', defaultMessage: 'New message' },
  search: { id: 'messages.search', defaultMessage: 'Search' },
  markAllFailed: {
    id: 'messages.mark_all_read_failed',
    defaultMessage:
      'Could not mark some conversations as read. Try again in a moment.',
  },
});

const matchesQuery = (
  haystack: { display_name: string; username: string; acct: string }[],
  title: string,
  query: string,
) => {
  const needle = query.trim().toLowerCase();

  if (needle === '') return true;

  if (title.toLowerCase().includes(needle)) return true;

  return haystack.some(
    (account) =>
      account.display_name.toLowerCase().includes(needle) ||
      account.username.toLowerCase().includes(needle) ||
      account.acct.toLowerCase().includes(needle),
  );
};

interface RoomListProps {
  headerControls?: React.ReactNode;
}

export const RoomList: React.FC<RoomListProps> = ({ headerControls }) => {
  const intl = useIntl();
  const history = useHistory();
  const dispatch = useAppDispatch();

  const match = useRouteMatch<{ roomId?: string }>('/messages/:roomId');
  const activeRoomId = match?.params.roomId;

  const [filter, setFilter] = useState<RoomFilter>('all');
  const [query, setQuery] = useState('');

  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const { categories } = useRoomCategories({ refresh: true });
  const activeCategory = resolveCategoryFilter(categoryFilter, categories);

  const order = useAppSelector((state) => selectDmRooms(state).order);
  const rooms = useAppSelector((state) => selectDmRooms(state).rooms);
  const next = useAppSelector((state) => selectDmRooms(state).next);
  const isLoading = useAppSelector((state) => selectDmRooms(state).isLoading);
  const loaded = useAppSelector((state) => selectDmRooms(state).loaded);
  const hasError = useAppSelector((state) => selectDmRooms(state).hasError);
  const drafts = useAppSelector(selectDmDrafts);

  useEffect(() => {
    void dispatch(fetchDmRooms({}));
  }, [dispatch]);

  const handleLoadMore = useCallback(() => {
    if (next) void dispatch(fetchDmRooms({ url: next }));
  }, [dispatch, next]);

  const handleCompose = useCallback(() => {
    dispatch(
      openModal({
        modalType: 'DM_RECIPIENT',
        modalProps: {
          onCreated: (roomId: string) => {
            history.push(`/messages/${roomId}`);
          },
        },
      }),
    );
  }, [dispatch, history]);

  const handleManageCategories = useCallback(() => {
    dispatch(openModal({ modalType: 'DM_CATEGORY_MANAGER', modalProps: {} }));
  }, [dispatch]);

  const handleQueryChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setQuery(event.target.value);
    },
    [],
  );

  const visibleRooms = useMemo(() => {
    let resolved = order.flatMap((roomId) => {
      const room = rooms[roomId];

      return room ? [room] : [];
    });

    resolved = filterRoomsByCategory(resolved, activeCategory);

    if (filter === 'unread') {
      resolved = resolved.filter((room) => room.unread_count > 0);
    }

    if (query.trim() !== '') {
      resolved = resolved.filter((room) =>
        matchesQuery(
          room.accounts,
          room.title ??
            room.accounts
              .map((entry) => entry.display_name || entry.username)
              .join(', '),
          query,
        ),
      );
    }

    return resolved;
  }, [activeCategory, filter, order, query, rooms]);

  const visibleRoomIds = useMemo(
    () => visibleRooms.map((room) => room.id),
    [visibleRooms],
  );
  const selection = useRoomSelection({
    visibleRoomIds,
    categories,
    activeCategory,
  });
  const { selecting } = selection;
  const selectedHaveFolder = selection.selected.some((roomId) =>
    Boolean(rooms[roomId]?.category_id),
  );

  const unreadRoomIds = useMemo(
    () =>
      order.flatMap((roomId) => {
        const room = rooms[roomId];

        return room && room.unread_count > 0 ? [roomId] : [];
      }),
    [order, rooms],
  );

  const [markingAllRead, setMarkingAllRead] = useState(false);

  const handleMarkAllRead = useCallback(() => {
    if (markingAllRead) return;

    setMarkingAllRead(true);

    void Promise.allSettled(
      unreadRoomIds.map((roomId) =>
        dispatch(markDmRoomRead({ roomId, skipAlert: true })).unwrap(),
      ),
    ).then((results) => {
      setMarkingAllRead(false);

      if (results.some((result) => result.status === 'rejected')) {
        dispatch(
          showAlert({ message: intl.formatMessage(messages.markAllFailed) }),
        );
      }

      return results;
    });
  }, [dispatch, intl, markingAllRead, unreadRoomIds]);

  const handleRetryLoad = useCallback(() => {
    void dispatch(fetchDmRooms({}));
  }, [dispatch]);

  const isSearching = query.trim() !== '';

  return (
    <div
      className={classNames('dm-room-list', {
        'dm-room-list--selecting': selecting,
      })}
      data-swipe-ignore={selecting ? '' : undefined}
    >
      <div className='dm-room-list__header'>
        <MobileMenuAvatarButton />

        <h1 className='dm-room-list__title'>
          {intl.formatMessage(messages.title)}
        </h1>

        <RoomFilterMenu
          active={filter}
          hasUnread={unreadRoomIds.length > 0 && !markingAllRead}
          onSelect={setFilter}
          onMarkAllRead={handleMarkAllRead}
        />

        <button
          type='button'
          className='dm-room-list__compose'
          title={intl.formatMessage(messages.compose)}
          aria-label={intl.formatMessage(messages.compose)}
          onClick={handleCompose}
        >
          <Icon id='message-plus' icon={AddIcon} />
        </button>

        {headerControls}
      </div>

      <div className='dm-room-list__search'>
        <Icon id='search' icon={SearchIcon} />

        <input
          type='search'
          value={query}
          placeholder={intl.formatMessage(messages.search)}
          aria-label={intl.formatMessage(messages.search)}
          onChange={handleQueryChange}
        />
      </div>

      <RoomCategoryTabs
        categories={categories}
        activeId={activeCategory}
        onSelect={setCategoryFilter}
        onManage={handleManageCategories}
        selecting={selecting}
        canEdit={order.length > 0}
        onChangeSelecting={selection.changeSelecting}
      />

      {selecting && (
        <RoomSelectActions
          selectedCount={selection.selected.length}
          visibleCount={visibleRoomIds.length}
          canRemove={selectedHaveFolder}
          busy={selection.busy}
          onSelectAll={selection.selectAll}
          onClearSelection={selection.clear}
          onMove={selection.moveSelected}
          onRemove={selection.removeSelected}
        />
      )}

      <ScrollableList
        scrollKey='messages'
        trackScroll={false}
        bindToDocument={false}
        isLoading={isLoading}
        showLoading={isLoading && !loaded}
        hasMore={Boolean(next) && !isSearching}
        onLoadMore={handleLoadMore}
        prepend={
          visibleRooms.length === 0 && Boolean(next) && !isSearching ? (
            <div className='dm-room-list__notice'>
              {activeCategory !== null ? (
                <FormattedMessage
                  id='messages.categories.none_on_page'
                  defaultMessage='No conversations in this category so far. Load more to keep looking.'
                />
              ) : (
                <FormattedMessage
                  id='messages.filter.none_on_page'
                  defaultMessage='Nothing unread so far. Load more to keep looking.'
                />
              )}
            </div>
          ) : undefined
        }
        emptyMessage={
          hasError ? (
            <div role='alert'>
              <p>
                <FormattedMessage
                  id='messages.load_failed'
                  defaultMessage='Could not load your conversations. Check your connection and try again.'
                />
              </p>

              <button
                type='button'
                className='dm-room-list__retry'
                onClick={handleRetryLoad}
              >
                <FormattedMessage
                  id='messages.load_retry'
                  defaultMessage='Try again'
                />
              </button>
            </div>
          ) : isSearching ? (
            <FormattedMessage
              id='messages.search_no_results'
              defaultMessage='No conversation matches.'
            />
          ) : activeCategory !== null ? (
            <FormattedMessage
              id='messages.categories.empty_list'
              defaultMessage='No conversations in this category yet. Use "Set category" in a conversation menu to add one.'
            />
          ) : filter === 'unread' ? (
            <FormattedMessage
              id='empty_column.messages_unread'
              defaultMessage='Nothing unread.'
            />
          ) : (
            <FormattedMessage
              id='empty_column.messages'
              defaultMessage='You have no conversations yet. Send someone a message to start one.'
            />
          )
        }
      >
        {visibleRooms.map((room) => (
          <RoomListItem
            key={room.id}
            room={room}
            myAccountId={me ?? ''}
            isActive={room.id === activeRoomId}
            draft={drafts[room.id]}
            categoryName={categoryNameOf(room, categories)}
            selection={
              selecting
                ? {
                    checked: selection.selectedSet.has(room.id),
                    onToggle: selection.toggle,
                  }
                : undefined
            }
          />
        ))}
      </ScrollableList>
    </div>
  );
};
