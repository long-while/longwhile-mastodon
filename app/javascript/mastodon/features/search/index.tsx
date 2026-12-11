import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';
import { Helmet } from 'react-helmet';
import { useHistory, useLocation } from 'react-router-dom';

import { List as ImmutableList } from 'immutable';

import SearchIcon from '@/styles/bird-theme-svg/search.svg?react';
import ArrowLeftIcon from '@/images/tabler/arrow-left.svg?react';
import FileSearchIcon from '@/styles/bird-theme-svg/file-search.svg?react';
import HashIcon from '@/styles/bird-theme-svg/hash.svg?react';
import UsersIcon from '@/styles/bird-theme-svg/users.svg?react';
import { expandSearch, submitSearch } from 'mastodon/actions/search';
import {
  STATUS_SEARCH_MAX_LENGTH,
  STATUS_SEARCH_MIN_LENGTH,
} from 'mastodon/api/status_search';
import type {
  StatusSearchFilter,
  StatusSearchQuery,
} from 'mastodon/api/status_search';
import { Account } from 'mastodon/components/account';
import { Column } from 'mastodon/components/column';
import type { ColumnRef } from 'mastodon/components/column';
import { ColumnHeader } from 'mastodon/components/column_header';
import { CompatibilityHashtag as Hashtag } from 'mastodon/components/hashtag';
import { HighlightQueryContext } from 'mastodon/components/highlight_query_context';
import { Icon } from 'mastodon/components/icon';
import type { IconProp } from 'mastodon/components/icon';
import ScrollableList from 'mastodon/components/scrollable_list';
import StatusList from 'mastodon/components/status_list';
import { Search } from 'mastodon/features/compose/components/search';
import { MobileMenuAvatarButton } from 'mastodon/features/ui/components/mobile_menu_avatar_button';
import { ButtonInTabsBar } from 'mastodon/features/ui/util/columns_context';
import { useSwipeDrawerScreen } from 'mastodon/hooks/useSwipeDrawerScreen';
import type { SearchResults as SearchResultsType } from 'mastodon/models/search';
import type { Hashtag as HashtagType } from 'mastodon/models/tags';
import { useAppDispatch, useAppSelector } from 'mastodon/store';
import { markAppBack } from 'mastodon/utils/app_back';

import { PostFilterChips } from './components/post_filter_chips';
import { SearchSection } from './components/search_section';
import { SearchTabs } from './components/search_tabs';
import {
  searchFilterFromParam,
  searchTabFromParam,
  tabHasPostFilter,
} from './search_params';
import type { SearchTab } from './search_params';
import { useStatusSearch } from './use_status_search';

const messages = defineMessages({
  title: { id: 'search_results.title', defaultMessage: 'Search for "{q}"' },
  emptyTitle: { id: 'navigation_bar.search', defaultMessage: 'Search' },
  back: { id: 'column_back_button.label', defaultMessage: 'Back' },
});

const INITIAL_PAGE_LIMIT = 10;
const INITIAL_DISPLAY = 3;

const hidePeek = <T,>(list: T[]) =>
  list.length > INITIAL_PAGE_LIMIT && list.length % INITIAL_PAGE_LIMIT === 1
    ? list.slice(0, -2)
    : list;

const hasNextPage = (list: unknown[]) =>
  list.length > INITIAL_PAGE_LIMIT && list.length % INITIAL_PAGE_LIMIT === 1;

const useSearchState = () => {
  const { search } = useLocation();
  const history = useHistory();
  const params = useMemo(() => new URLSearchParams(search), [search]);

  const update = useCallback(
    (changes: { type?: SearchTab; filter?: StatusSearchFilter }) => {
      const next = new URLSearchParams(search);

      Object.entries(changes).forEach(([key, value]) => {
        if (value === 'all') next.delete(key);
        else next.set(key, value);
      });

      history.replace({ search: next.toString() });
    },
    [history, search],
  );

  return {
    q: (params.get('q') ?? '').trim(),
    tab: searchTabFromParam(params.get('type')),
    filter: searchFilterFromParam(params.get('filter')),
    update,
  };
};

const useProfileSearch = (
  q: string,
  tab: SearchTab,
  filter: StatusSearchFilter,
) => {
  const dispatch = useAppDispatch();
  const results = useAppSelector((state) => state.search.results);
  const isLoading = useAppSelector((state) => state.search.loading);
  const type = tab === 'accounts' || tab === 'hashtags' ? tab : undefined;
  const wanted =
    q.length > 0 && (!!type || (tab === 'all' && filter === 'all'));

  useEffect(() => {
    if (wanted) void dispatch(submitSearch({ q, type }));
  }, [dispatch, q, type, wanted]);

  const loadMore = useCallback(() => {
    if (type) void dispatch(expandSearch({ type }));
  }, [dispatch, type]);

  return {
    results: wanted ? (results ?? null) : null,
    isLoading: wanted && isLoading,
    loadMore,
  };
};

const SectionTitle: React.FC<{
  id: string;
  icon: IconProp;
  children: React.ReactNode;
}> = ({ id, icon, children }) => (
  <>
    <Icon id={id} icon={icon} />
    {children}
  </>
);

const AllTabSections: React.FC<{
  results: SearchResultsType | null;
  hasPosts: boolean;
  onSelect: (tab: SearchTab) => void;
}> = ({ results, hasPosts, onSelect }) => {
  const accounts = results?.accounts ?? [];
  const hashtags = results?.hashtags ?? [];
  const handleMoreAccounts = useCallback(() => {
    onSelect('accounts');
  }, [onSelect]);
  const handleMoreHashtags = useCallback(() => {
    onSelect('hashtags');
  }, [onSelect]);

  if (accounts.length + hashtags.length === 0) return null;

  return (
    <>
      {accounts.length > 0 && (
        <SearchSection
          title={
            <SectionTitle id='search-section-users' icon={UsersIcon}>
              <FormattedMessage
                id='search_results.accounts'
                defaultMessage='Profiles'
              />
            </SectionTitle>
          }
          onClickMore={
            accounts.length > INITIAL_DISPLAY ? handleMoreAccounts : undefined
          }
        >
          {accounts.slice(0, INITIAL_DISPLAY).map((id) => (
            <Account key={id} id={id} />
          ))}
        </SearchSection>
      )}

      {hashtags.length > 0 && (
        <SearchSection
          title={
            <SectionTitle id='search-section-hashtag' icon={HashIcon}>
              <FormattedMessage
                id='search_results.hashtags'
                defaultMessage='Hashtags'
              />
            </SectionTitle>
          }
          onClickMore={
            hashtags.length > INITIAL_DISPLAY ? handleMoreHashtags : undefined
          }
        >
          {hashtags.slice(0, INITIAL_DISPLAY).map((hashtag) => (
            <Hashtag key={hashtag.name} hashtag={hashtag} />
          ))}
        </SearchSection>
      )}

      {hasPosts && (
        <div className='search-results__section search-page__posts-title'>
          <div className='search-results__section__header'>
            <h3>
              <SectionTitle id='search-section-posts' icon={FileSearchIcon}>
                <FormattedMessage
                  id='search_results.statuses'
                  defaultMessage='Posts'
                />
              </SectionTitle>
            </h3>
          </div>
        </div>
      )}
    </>
  );
};

const EDITION_URL = 'https://crepe.cm/ko/@longwhile/lw5w0ofg';

const renderEditionLink = (chunks: React.ReactNode) => (
  <a
    className='search-results__edition-link'
    href={EDITION_URL}
    target='_blank'
    rel='noopener'
  >
    {chunks}
  </a>
);

const NoSearchYetMessage: React.FC = () => (
  <span>
    <FormattedMessage
      id='search_results.edition_intro'
      defaultMessage='Mastodon <link>Longwhile Edition</link> supports search!'
      values={{ link: renderEditionLink }}
    />
    <br />
    <FormattedMessage
      id='search_results.no_search_yet'
      defaultMessage='Try searching for posts, profiles or hashtags.'
    />
  </span>
);

const PostsEmptyMessage: React.FC<{
  q: string;
  tab: SearchTab;
  error: string | null;
  hasSections: boolean;
}> = ({ q, tab, error, hasSections }) => {
  if (!q) return <NoSearchYetMessage />;

  if (hasSections) return null;

  if (q.length < STATUS_SEARCH_MIN_LENGTH) {
    return (
      <FormattedMessage
        id='status_search.too_short'
        defaultMessage='Enter at least {count} characters.'
        values={{ count: STATUS_SEARCH_MIN_LENGTH }}
      />
    );
  }

  if (error !== null) {
    return error ? (
      <span>{error}</span>
    ) : (
      <FormattedMessage
        id='status_search.error'
        defaultMessage='Could not search. Please try again later.'
      />
    );
  }

  return tab === 'statuses' ? (
    <FormattedMessage
      id='status_search.no_results'
      defaultMessage='No posts found.'
    />
  ) : (
    <FormattedMessage
      id='search_results.no_results'
      defaultMessage='No results.'
    />
  );
};

const PostResults: React.FC<{
  q: string;
  tab: SearchTab;
  filter: StatusSearchFilter;
  profiles: ReturnType<typeof useProfileSearch>;
  onSelectTab: (tab: SearchTab) => void;
  multiColumn: boolean;
}> = ({ q, tab, filter, profiles, onSelectTab, multiColumn }) => {
  const query: StatusSearchQuery = useMemo(
    () => ({ q: q.slice(0, STATUS_SEARCH_MAX_LENGTH), filter, source: 'all' }),
    [q, filter],
  );
  const posts = useStatusSearch(
    query,
    query.q.length >= STATUS_SEARCH_MIN_LENGTH,
  );
  const statusIds = useMemo(
    () => ImmutableList(posts.statusIds),
    [posts.statusIds],
  );
  const showSections = tab === 'all' && filter === 'all';
  const sectionResults = showSections ? profiles.results : null;
  const hasSections =
    (sectionResults?.accounts.length ?? 0) +
      (sectionResults?.hashtags.length ?? 0) >
    0;

  return (
    <HighlightQueryContext.Provider value={query.q || null}>
      <StatusList
        trackScroll={false}
        statusIds={statusIds}
        scrollKey={`search-${tab}-${filter}-${query.q}`}
        hasMore={!!posts.next}
        isLoading={posts.isLoading || profiles.isLoading}
        onLoadMore={posts.loadMore}
        prepend={
          <AllTabSections
            results={sectionResults}
            hasPosts={statusIds.size > 0}
            onSelect={onSelectTab}
          />
        }
        alwaysPrepend
        emptyMessage={
          <PostsEmptyMessage
            q={query.q}
            tab={tab}
            error={posts.error}
            hasSections={hasSections}
          />
        }
        bindToDocument={!multiColumn}
      />
    </HighlightQueryContext.Provider>
  );
};

const renderAccountsAndHashtags = (
  tab: 'accounts' | 'hashtags',
  results: SearchResultsType,
) =>
  tab === 'accounts'
    ? hidePeek<string>(results.accounts).map((id) => (
        <Account key={id} id={id} />
      ))
    : hidePeek<HashtagType>(results.hashtags).map((hashtag) => (
        <Hashtag key={hashtag.name} hashtag={hashtag} />
      ));

const ProfileResults: React.FC<{
  q: string;
  tab: 'accounts' | 'hashtags';
  profiles: ReturnType<typeof useProfileSearch>;
}> = ({ q, tab, profiles }) => {
  const { results, isLoading, loadMore } = profiles;

  return (
    <ScrollableList
      scrollKey={`search-${tab}-${q}`}
      isLoading={isLoading}
      showLoading={isLoading && !results}
      onLoadMore={loadMore}
      hasMore={results ? hasNextPage(results[tab]) : false}
      emptyMessage={
        q ? (
          <FormattedMessage
            id='search_results.no_results'
            defaultMessage='No results.'
          />
        ) : (
          <NoSearchYetMessage />
        )
      }
      bindToDocument
    >
      {results ? renderAccountsAndHashtags(tab, results) : []}
    </ScrollableList>
  );
};

const SearchBarLeading: React.FC<{ q: string }> = ({ q }) => {
  const intl = useIntl();
  const history = useHistory();
  const handleBack = useCallback(() => {
    markAppBack('button');
    history.replace({ pathname: '/search', search: '' });
  }, [history]);

  if (!q) return <MobileMenuAvatarButton />;

  return (
    <button
      type='button'
      className='search-page__back'
      onClick={handleBack}
      aria-label={intl.formatMessage(messages.back)}
    >
      <Icon id='lw-search-back' icon={ArrowLeftIcon} />
    </button>
  );
};

const preventFocusLoss = (event: React.PointerEvent | React.MouseEvent) => {
  event.preventDefault();
};

const SearchHeader: React.FC<{
  q: string;
  tab: SearchTab;
  onSelectTab: (tab: SearchTab) => void;
}> = ({ q, tab, onSelectTab }) => {
  const [focused, setFocused] = useState(false);
  const [resetCount, setResetCount] = useState(0);

  useSwipeDrawerScreen(!q);

  const handleFocus = useCallback((event: React.FocusEvent) => {
    if (event.target instanceof Element && event.target.closest('.search')) {
      setFocused(true);
    }
  }, []);
  const handleBlur = useCallback((event: React.FocusEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setFocused(false);
    }
  }, []);
  const handleCancel = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setFocused(false);
    setResetCount((count) => count + 1);
  }, []);

  return (
    <div className='search-page__header'>
      <div
        className={classNames('search-page__bar', {
          'search-page__bar--focused': focused,
        })}
        onFocus={handleFocus}
        onBlur={handleBlur}
      >
        {!focused && <SearchBarLeading q={q} />}
        <Search key={`${q}:${resetCount}`} singleColumn initialValue={q} />
        {focused && (
          <button
            type='button'
            className='search-page__cancel'
            onPointerDown={preventFocusLoss}
            onMouseDown={preventFocusLoss}
            onClick={handleCancel}
          >
            <FormattedMessage id='search.cancel' defaultMessage='Cancel' />
          </button>
        )}
      </div>
      {q && <SearchTabs active={tab} onChange={onSelectTab} />}
    </div>
  );
};

export const SearchResults: React.FC<{ multiColumn: boolean }> = ({
  multiColumn,
}) => {
  const columnRef = useRef<ColumnRef>(null);
  const intl = useIntl();
  const { q, tab, filter, update } = useSearchState();
  const profiles = useProfileSearch(q, tab, filter);
  const title = q
    ? intl.formatMessage(messages.title, { q })
    : intl.formatMessage(messages.emptyTitle);

  const handleHeaderClick = useCallback(() => {
    columnRef.current?.scrollTop();
  }, []);
  const handleSelectTab = useCallback(
    (type: SearchTab) => {
      update({ type });
    },
    [update],
  );
  const handleSelectFilter = useCallback(
    (next: StatusSearchFilter) => {
      update({ filter: next });
    },
    [update],
  );

  const header = <SearchHeader q={q} tab={tab} onSelectTab={handleSelectTab} />;

  return (
    <Column bindToDocument={!multiColumn} ref={columnRef} label={title}>
      {multiColumn ? (
        <>
          <ColumnHeader
            icon='search'
            iconComponent={SearchIcon}
            title={title}
            onClick={handleHeaderClick}
            multiColumn
          />
          {header}
        </>
      ) : (
        <ButtonInTabsBar>{header}</ButtonInTabsBar>
      )}

      {q && tabHasPostFilter(tab) && (
        <PostFilterChips filter={filter} onChange={handleSelectFilter} />
      )}

      <div className='explore__search-results' data-nosnippet>
        {tab === 'accounts' || tab === 'hashtags' ? (
          <ProfileResults q={q} tab={tab} profiles={profiles} />
        ) : (
          <PostResults
            q={q}
            tab={tab}
            filter={filter}
            profiles={profiles}
            onSelectTab={handleSelectTab}
            multiColumn={multiColumn}
          />
        )}
      </div>

      <Helmet>
        <title>{title}</title>
        <meta name='robots' content='noindex' />
      </Helmet>
    </Column>
  );
};

// eslint-disable-next-line import/no-default-export
export default SearchResults;
