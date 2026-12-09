import { Provider } from 'react-redux';

import { act, fireEvent, render } from '@testing-library/react';

import { closeNavigation } from 'mastodon/actions/navigation';
import { store } from 'mastodon/store';
import { registerSwipeScreen } from 'mastodon/utils/swipe_navigation';
import type { SwipeScreen } from 'mastodon/utils/swipe_navigation';

import {
  DRAWER_ACTIVE_CLASS,
  DRAWER_DRAGGING_CLASS,
  currentDrawerProgress,
  enableDrawerPush,
  isDrawerAnimating,
} from '../../util/drawer_motion';
import { animateTabChange, resetTabSlideState } from '../../util/tab_slide';
import {
  SwipeNavigation,
  TAB_SETTLE_MS,
  TAB_SWIPING_CLASS,
} from '../swipe_navigation';

vi.mock('mastodon/utils/display_mode', () => ({
  isStandaloneDisplay: () => true,
}));

const root = document.documentElement;
let page: HTMLDivElement;
let unregister: (() => void) | null = null;

const touch = (type: 'Start' | 'Move' | 'End', x: number, fingers = 1) => {
  const touches = Array.from({ length: type === 'End' ? 0 : fingers }, () => ({
    clientX: x,
    clientY: 300,
  }));
  const fire = {
    Start: fireEvent.touchStart,
    Move: fireEvent.touchMove,
    End: fireEvent.touchEnd,
  }[type];

  fire(page, { touches, changedTouches: touches });
};

const drag = (from: number, to: number) => {
  touch('Start', from);
  touch('Move', from + Math.sign(to - from) * 20);
  touch('Move', to);
};

const flushSettle = () => {
  vi.advanceTimersByTime(TAB_SETTLE_MS + 50);
};

beforeEach(() => {
  resetTabSlideState();
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'requestAnimationFrame',
      'cancelAnimationFrame',
    ],
  });
  page = document.createElement('div');
  page.className = 'columns-area--mobile';
  document.body.appendChild(page);
  render(
    <Provider store={store}>
      <SwipeNavigation />
    </Provider>,
  );
});

afterEach(() => {
  resetTabSlideState();
  unregister?.();
  unregister = null;
  enableDrawerPush(false);
  act(() => {
    store.dispatch(closeNavigation());
  });
  page.remove();
  vi.useRealTimers();
});

describe('SwipeNavigation', () => {
  it('puts the page back when a second finger lands mid-swipe', () => {
    const select = vi.fn();
    unregister = registerSwipeScreen({
      count: 2,
      active: 0,
      drawerOnFirst: true,
      select,
    });

    drag(300, 150);
    expect(page.style.transform).toBe('translate3d(-150px, 0, 0)');

    touch('Start', 150, 2);
    expect(page.style.transform).toBe('translate3d(0px, 0, 0)');
    flushSettle();
    expect(page.style.transform).toBe('');
    expect(root.classList.contains(TAB_SWIPING_CLASS)).toBe(false);
    expect(select).not.toHaveBeenCalled();
  });

  it('ignores a new swipe until the previous one has settled', () => {
    const select = vi.fn();
    unregister = registerSwipeScreen({
      count: 3,
      active: 0,
      drawerOnFirst: true,
      select,
    });

    drag(1000, 20);
    touch('End', 20);
    drag(1000, 800);
    expect(page.style.transform).not.toBe('translate3d(-200px, 0, 0)');

    flushSettle();
    expect(select).toHaveBeenCalledTimes(1);
    expect(select).toHaveBeenCalledWith(1);
    expect(page.style.transform).toBe('');
  });

  it('does not drag the drawer unless the push drawer is on', () => {
    unregister = registerSwipeScreen({ count: 1, active: 0, drawerOnFirst: true });

    drag(100, 250);
    touch('End', 250);

    expect(root.classList.contains(DRAWER_ACTIVE_CLASS)).toBe(false);
    expect(root.classList.contains(DRAWER_DRAGGING_CLASS)).toBe(false);
    expect(store.getState().navigation.open).toBe(false);
  });

  it('leaves the page alone while something else holds it (pull to refresh)', () => {
    const select = vi.fn();
    unregister = registerSwipeScreen({
      count: 2,
      active: 0,
      drawerOnFirst: true,
      select,
    });
    page.style.transform = 'translate3d(0, 60px, 0)';

    drag(300, 100);
    touch('End', 100);
    flushSettle();

    expect(page.style.transform).toBe('translate3d(0, 60px, 0)');
    expect(select).not.toHaveBeenCalled();
  });

  describe('the push drawer', () => {
    beforeEach(() => {
      enableDrawerPush(true);
      unregister = registerSwipeScreen({ count: 1, active: 0, drawerOnFirst: true });
    });

    it('opens on release and glides to the end with a spring', () => {
      drag(100, 250);
      touch('End', 250);

      expect(store.getState().navigation.open).toBe(true);
      expect(isDrawerAnimating()).toBe(true);

      vi.advanceTimersByTime(2000);
      expect(currentDrawerProgress()).toBe(1);
      expect(isDrawerAnimating()).toBe(false);
    });

    it('is caught mid-glide by a new touch and put back on course if it was only a tap', () => {
      drag(100, 250);
      touch('End', 250);
      vi.advanceTimersByTime(48);

      touch('Start', 300);
      const caught = currentDrawerProgress();
      expect(isDrawerAnimating()).toBe(false);
      expect(caught).toBeGreaterThan(0);
      expect(caught).toBeLessThan(1);

      vi.advanceTimersByTime(500);
      expect(currentDrawerProgress()).toBe(caught);

      touch('End', 300);
      vi.advanceTimersByTime(2000);
      expect(currentDrawerProgress()).toBe(1);
    });

    it('carries on from where it was caught instead of jumping to an end', () => {
      drag(100, 250);
      touch('End', 250);
      vi.advanceTimersByTime(48);

      touch('Start', 300);
      const caught = currentDrawerProgress();
      touch('Move', 280);
      expect(currentDrawerProgress()).toBeCloseTo(caught, 4);

      touch('Move', 220);
      expect(currentDrawerProgress()).toBeCloseTo(caught - 60 / 285, 4);
    });
  });
});

describe('sliding in the real page of the neighbour tab', () => {
  let pane: HTMLDivElement;

  const ghost = () => document.querySelector('.lw-swipe-ghost');
  const ghostShown = () => !!ghost()?.classList.contains('lw-swipe-ghost--visible');

  const registerTabs = (overrides: Partial<SwipeScreen> = {}) => {
    const select = vi.fn();

    unregister = registerSwipeScreen({
      count: 2,
      active: 0,
      drawerOnFirst: true,
      select,
      peek: () => ({ element: pane, anchor: null }),
      ...overrides,
    });

    return select;
  };

  beforeEach(() => {
    pane = document.createElement('div');
    pane.className = 'lw-tab-pane lw-tab-pane--hidden';
    page.appendChild(pane);
  });

  it('puts the neighbour next to the page while dragging, without the grey placeholder', () => {
    registerTabs();

    drag(300, 150);

    expect(pane.dataset.peek).toBe('true');
    expect(pane.style.getPropertyValue('--lw-peek-x')).toBe('1036px');
    expect(ghostShown()).toBe(false);
  });

  it('comes from the left for the previous tab', () => {
    registerTabs({ active: 1 });

    drag(100, 250);

    expect(pane.style.getPropertyValue('--lw-peek-x')).toBe('-1036px');
  });

  it('falls back to the grey placeholder when the neighbour is not alive', () => {
    registerTabs({ peek: () => null });

    drag(300, 150);

    expect(pane.dataset.peek).toBeUndefined();
    expect(ghostShown()).toBe(true);
  });

  it('switches tabs and cleans up in the same step, so no empty frame shows', () => {
    const select = registerTabs();

    drag(1000, 20);
    touch('End', 20);
    vi.advanceTimersByTime(TAB_SETTLE_MS);

    expect(select).toHaveBeenCalledWith(1);
    expect(page.style.transform).toBe('');
    expect(pane.dataset.peek).toBeUndefined();
    expect(pane.style.getPropertyValue('--lw-peek-x')).toBe('');
    expect(root.classList.contains(TAB_SWIPING_CLASS)).toBe(false);
  });

  it('puts the neighbour away when the swipe is cancelled', () => {
    const select = registerTabs();

    drag(300, 150);
    touch('Start', 150, 2);
    flushSettle();

    expect(select).not.toHaveBeenCalled();
    expect(pane.dataset.peek).toBeUndefined();
    expect(page.style.transform).toBe('');
  });

  describe('tapping a tab', () => {
    const animate = vi.fn();

    beforeEach(() => {
      animate.mockClear();
      page.animate = animate;
    });

    it('slides the real neighbour in and switches when it has arrived', () => {
      const select = registerTabs();
      const screen = { active: 0, count: 2, drawerOnFirst: true, select, peek: () => ({ element: pane, anchor: null }) };
      const commit = vi.fn();

      expect(animateTabChange(screen, 1, commit)).toBe(true);
      expect(pane.dataset.peek).toBe('true');
      expect(page.style.transform).toBe('translate3d(-1036px, 0, 0)');
      expect(select).not.toHaveBeenCalled();

      vi.advanceTimersByTime(TAB_SETTLE_MS);

      expect(select).toHaveBeenCalledWith(1);
      expect(page.style.transform).toBe('');
      expect(pane.dataset.peek).toBeUndefined();
    });

    it('ignores a second tap while the slide is running', () => {
      const select = registerTabs();
      const screen = { active: 0, count: 2, drawerOnFirst: true, select, peek: () => ({ element: pane, anchor: null }) };

      animateTabChange(screen, 1, vi.fn());
      const again = vi.fn();

      expect(animateTabChange(screen, 1, again)).toBe(true);
      expect(again).not.toHaveBeenCalled();
      vi.advanceTimersByTime(TAB_SETTLE_MS);
      expect(select).toHaveBeenCalledTimes(1);
    });

    it('switches at once and only slides the new content in when there is no neighbour page', () => {
      const commit = vi.fn();
      const screen = { active: 0, count: 2, drawerOnFirst: true };

      expect(animateTabChange(screen, 1, commit)).toBe(true);

      expect(commit).toHaveBeenCalledTimes(1);
      expect(animate).toHaveBeenCalledTimes(1);
    });

    it('leaves it to the caller when motion is reduced', () => {
      document.body.classList.add('reduce-motion');
      const commit = vi.fn();

      expect(animateTabChange({ active: 0, count: 2, drawerOnFirst: true }, 1, commit)).toBe(false);
      expect(commit).not.toHaveBeenCalled();

      document.body.classList.remove('reduce-motion');
    });

    it('does not animate a jump over a tab', () => {
      const commit = vi.fn();

      expect(animateTabChange({ active: 0, count: 3, drawerOnFirst: true }, 2, commit)).toBe(false);
    });
  });
});

