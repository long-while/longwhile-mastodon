import { fromJS } from 'immutable';
import type { Map as ImmutableMap } from 'immutable';
import { Provider } from 'react-redux';

import {
  scrollTopTimeline,
  TIMELINE_EXPAND_SUCCESS,
  TIMELINE_UPDATE,
} from 'mastodon/actions/timelines';
import { store } from 'mastodon/store';
import { act, fireEvent, render, screen } from 'mastodon/test_helpers';

import {
  NewPostsPill,
  pendingNewPosts,
  showsNewPostsPill,
} from '../new_posts_pill';

const timeline = (value: Record<string, unknown>) =>
  fromJS({
    items: [],
    pendingItems: [],
    unread: 0,
    top: true,
    ...value,
  }) as ImmutableMap<string, unknown>;

const timelineState = (id: string) =>
  (store.getState().timelines as ImmutableMap<string, unknown>).get(
    id,
  ) as ImmutableMap<string, unknown>;

describe('pendingNewPosts', () => {
  it('counts the unread items at the head of the list', () => {
    expect(
      pendingNewPosts(timeline({ items: ['3', '2', '1'], unread: 2 })),
    ).toEqual({ count: 2, statusIds: ['3', '2'] });
  });

  it('prefers the pending queue when slow mode keeps new posts aside', () => {
    expect(
      pendingNewPosts(
        timeline({ items: ['1'], pendingItems: ['5', '4'], unread: 2 }),
      ),
    ).toEqual({ count: 2, statusIds: ['5', '4'] });
  });

  it('counts posts, not gap markers, when picking the newest', () => {
    expect(
      pendingNewPosts(timeline({ items: ['3', null, '2', '1'], unread: 2 }))
        .statusIds,
    ).toEqual(['3', '2']);
  });

  it('is empty for an unknown timeline', () => {
    expect(pendingNewPosts(undefined)).toEqual({ count: 0, statusIds: [] });
  });
});

describe('showsNewPostsPill', () => {
  it('stays hidden at the top, where new posts come straight in', () => {
    expect(showsNewPostsPill(timeline({ items: ['1'], unread: 1 }))).toBe(
      false,
    );
  });

  it('shows while reading further down with posts piling up', () => {
    expect(
      showsNewPostsPill(timeline({ items: ['1'], unread: 1, top: false })),
    ).toBe(true);
  });

  it('stays hidden when nothing new has arrived', () => {
    expect(showsNewPostsPill(timeline({ items: ['1'], top: false }))).toBe(
      false,
    );
  });
});

describe('<NewPostsPill />', () => {
  let seq = 0;

  const seed = () => {
    seq += 1;
    const id = `pill-test-${seq}`;

    store.dispatch({
      type: TIMELINE_EXPAND_SUCCESS,
      timeline: id,
      statuses: [{ id: '100' }],
      next: null,
      partial: false,
      isLoadingRecent: false,
      usePendingItems: false,
    });

    return id;
  };

  const arrive = (timelineId: string, statusId: string, pending = false) => {
    act(() => {
      store.dispatch({
        type: TIMELINE_UPDATE,
        timeline: timelineId,
        status: { id: statusId },
        usePendingItems: pending,
      });
    });
  };

  const renderPill = (timelineId: string, onScrollToTop = vi.fn()) => {
    render(
      <Provider store={store}>
        <NewPostsPill timelineId={timelineId} onScrollToTop={onScrollToTop} />
      </Provider>,
    );

    return onScrollToTop;
  };

  it('appears with the count once the reader has scrolled away from the top', () => {
    const id = seed();
    renderPill(id);

    arrive(id, '101');
    expect(screen.queryByRole('button')).toBeNull();

    act(() => {
      store.dispatch(scrollTopTimeline(id, false));
    });
    arrive(id, '102');
    arrive(id, '103');

    expect(
      screen.getByRole('button', { name: '2 new posts, scroll to top' }),
    ).toBeTruthy();
  });

  it('scrolls to the top and hides itself when pressed, then disappears at the top', () => {
    const id = seed();
    const onScrollToTop = renderPill(id);

    act(() => {
      store.dispatch(scrollTopTimeline(id, false));
    });
    arrive(id, '201');

    fireEvent.click(screen.getByRole('button'));

    expect(onScrollToTop).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button')).toBeNull();

    act(() => {
      store.dispatch(scrollTopTimeline(id, true));
    });
    expect(timelineState(id).get('unread')).toBe(0);
  });

  it('comes back for posts that arrive after the next scroll down', () => {
    const id = seed();
    renderPill(id);

    act(() => {
      store.dispatch(scrollTopTimeline(id, false));
    });
    arrive(id, '301');
    fireEvent.click(screen.getByRole('button'));

    act(() => {
      store.dispatch(scrollTopTimeline(id, true));
    });
    act(() => {
      store.dispatch(scrollTopTimeline(id, false));
    });
    arrive(id, '302');

    expect(
      screen.getByRole('button', { name: '1 new post, scroll to top' }),
    ).toBeTruthy();
  });

  it('spreads the pending queue into the list when pressed in slow mode', () => {
    const id = seed();
    renderPill(id);

    act(() => {
      store.dispatch(scrollTopTimeline(id, false));
    });
    arrive(id, '401', true);
    arrive(id, '402', true);

    fireEvent.click(screen.getByRole('button', { name: /2 new posts/ }));

    const state = timelineState(id);
    expect(state.get('pendingItems')).toEqual(fromJS([]));
    expect(
      (state.get('items') as { toArray: () => string[] }).toArray(),
    ).toEqual(['402', '401', '100']);
  });
});
