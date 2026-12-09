import { IntlProvider } from 'react-intl';

import { MemoryRouter } from 'react-router-dom';

import { Provider } from 'react-redux';

import { act, render } from '@testing-library/react';

import { TabPaneContext } from 'mastodon/features/ui/util/tab_pane_context';
import { store } from 'mastodon/store';
import {
  clearScrollAnchors,
  getScrollAnchor,
  saveScrollAnchor,
} from 'mastodon/utils/scroll_anchor';

import ScrollableList from '../scrollable_list';

const ITEM_HEIGHT = 300;
const scrollingElement = () => document.scrollingElement || document.body;
const layout = { scrollTop: 0, tops: {}, listTop: 100 };
const observers = [];

const scrollTo = (value) => {
  layout.scrollTop = value;
  document.dispatchEvent(new Event('scroll'));
};

const listItems = (ids) =>
  ids.map((id, index) => {
    layout.tops[id] = 200 + index * ITEM_HEIGHT;
    return <div key={id}>{id}</div>;
  });

const scrollKeyRef = { current: null };

const tree = (ids, hidden, props = {}) => (
  <Provider store={store}>
    <IntlProvider locale='en'>
      <MemoryRouter>
        <TabPaneContext.Provider value={{ hidden, scrollKeyRef }}>
          <ScrollableList scrollKey='hidden-test' bindToDocument rememberPosition trackScroll={false} {...props}>
            {listItems(ids)}
          </ScrollableList>
        </TabPaneContext.Provider>
      </MemoryRouter>
    </IntlProvider>
  </Provider>
);

beforeAll(() => {
  globalThis.IntersectionObserver = class {
    observed = new Set();
    disconnected = 0;

    constructor () { observers.push(this); }
    observe (node) { this.observed.add(node); }
    unobserve (node) { this.observed.delete(node); }
    disconnect () { this.observed.clear(); this.disconnected += 1; }
  };

  Object.defineProperty(scrollingElement(), 'scrollTop', {
    configurable: true,
    get: () => layout.scrollTop,
    set: (value) => { layout.scrollTop = value; },
  });

  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function () {
    const id = this.getAttribute?.('data-id');
    let top = 0;
    if (id && id in layout.tops) top = layout.tops[id] - layout.scrollTop;
    else if (this.classList?.contains('scrollable')) top = layout.listTop - layout.scrollTop;
    return { top, bottom: top + ITEM_HEIGHT, height: ITEM_HEIGHT, left: 0, right: 0, width: 0, x: 0, y: top };
  });
});

afterAll(() => {
  vi.restoreAllMocks();
  delete scrollingElement().scrollTop;
});

beforeEach(() => {
  vi.useFakeTimers();
  clearScrollAnchors();
  observers.length = 0;
  scrollKeyRef.current = null;
  layout.scrollTop = 0;
  layout.tops = {};
  layout.listTop = 100;
});

afterEach(() => {
  vi.useRealTimers();
});

const IDS = ['a', 'b', 'c', 'd'];

describe('<ScrollableList /> inside a hidden tab pane', () => {
  it('tells the pane which scroll key it uses', () => {
    render(tree(IDS, false));

    expect(scrollKeyRef.current).toBe('hidden-test');
  });

  it('writes down the post at the top edge the moment the pane is hidden', () => {
    const { rerender } = render(tree(IDS, false));
    scrollTo(820);

    rerender(tree(IDS, true));

    expect(getScrollAnchor('hidden-test')).toEqual({ id: 'c', offset: -20 });
  });

  it('forgets the position when hidden from the top, so new posts show when it comes back', () => {
    saveScrollAnchor('hidden-test', { id: 'c', offset: -20 });
    const { rerender } = render(tree(IDS, false));
    scrollTo(10);

    rerender(tree(IDS, true));

    expect(getScrollAnchor('hidden-test')).toBeUndefined();
  });

  it('ignores scrolling of the document while hidden', () => {
    const onLoadMore = vi.fn();
    const onScrollToTop = vi.fn();
    const { rerender } = render(
      tree(IDS, false, { onLoadMore, onScrollToTop, hasMore: true }),
    );
    onScrollToTop.mockClear();
    onLoadMore.mockClear();

    rerender(tree(IDS, true, { onLoadMore, onScrollToTop, hasMore: true }));
    scrollTo(1000);
    scrollTo(0);
    vi.runAllTimers();

    expect(onLoadMore).not.toHaveBeenCalled();
    expect(onScrollToTop).not.toHaveBeenCalled();
  });

  it('does not move the document scroll when new posts arrive while hidden', () => {
    const { rerender } = render(tree(['b', 'c', 'd'], false));
    scrollTo(500);
    rerender(tree(['b', 'c', 'd'], true));
    layout.scrollTop = 40;

    rerender(tree(['a', 'b', 'c', 'd'], true));
    vi.runAllTimers();

    expect(layout.scrollTop).toBe(40);
  });

  it('puts the post back where it was when shown again, before the next paint', () => {
    const { rerender } = render(tree(IDS, false));
    scrollTo(820);
    rerender(tree(IDS, true));
    layout.scrollTop = 0;

    rerender(tree(IDS, false));

    expect(layout.scrollTop).toBe(820);
  });

  it('finds the post again even when new posts were added on top meanwhile', () => {
    const { rerender } = render(tree(['b', 'c', 'd'], false));
    scrollTo(520);
    rerender(tree(['b', 'c', 'd'], true));
    layout.scrollTop = 0;

    rerender(tree(['a', 'b', 'c', 'd'], false));

    expect(layout.scrollTop).toBe(820);
  });

  it('goes to the top when shown again and nothing was remembered', () => {
    const { rerender } = render(tree(IDS, false));
    rerender(tree(IDS, true));
    layout.scrollTop = 700;

    rerender(tree(IDS, false));

    expect(layout.scrollTop).toBe(0);
  });

  it('keeps the hide-time position when it is torn down while hidden', () => {
    const { rerender, unmount } = render(tree(IDS, false));
    scrollTo(820);
    rerender(tree(IDS, true));
    layout.scrollTop = 0;

    unmount();

    expect(getScrollAnchor('hidden-test')).toEqual({ id: 'c', offset: -20 });
  });

  it('stops watching posts while hidden and watches them all again when shown', () => {
    const { rerender } = render(tree(IDS, false));
    const [observer] = observers;
    expect(observer.observed.size).toBe(IDS.length);

    rerender(tree(IDS, true));
    expect(observer.observed.size).toBe(0);

    rerender(tree(IDS, false));
    expect(observer.observed.size).toBe(IDS.length);
  });

  it('does not restore anything for lists that do not remember their position', () => {
    saveScrollAnchor('hidden-test', { id: 'c', offset: -20 });
    const { rerender } = render(tree(IDS, false, { rememberPosition: false }));
    layout.scrollTop = 300;
    rerender(tree(IDS, true, { rememberPosition: false }));
    act(() => {
      layout.scrollTop = 300;
    });

    rerender(tree(IDS, false, { rememberPosition: false }));

    expect(layout.scrollTop).toBe(300);
  });
});
