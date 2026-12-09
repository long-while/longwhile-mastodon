import { fireEvent, render, screen } from '@testing-library/react';

import {
  TAB_SETTLE_MS,
  resetTabSlideState,
  setSwipeGhost,
} from 'mastodon/features/ui/util/tab_slide';

import { SwipeTabs } from '../swipe_tabs';

vi.mock('mastodon/utils/display_mode', () => ({
  isStandaloneDisplay: () => true,
}));

vi.mock('mastodon/is_mobile', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  layoutFromWindow: () => 'mobile',
}));

const TABS = [
  { key: 'one', label: 'One' },
  { key: 'two', label: 'Two' },
];

let page: HTMLDivElement;
let pane: HTMLDivElement;
const peekFor = () => ({ element: pane, anchor: null });
const animate = vi.fn();

beforeEach(() => {
  resetTabSlideState();
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'],
  });
  animate.mockClear();
  page = document.createElement('div');
  page.className = 'columns-area--mobile';
  page.animate = animate;
  document.body.appendChild(page);
});

afterEach(() => {
  setSwipeGhost(null);
  page.remove();
  vi.useRealTimers();
});

describe('<SwipeTabs /> tapping in the home screen app', () => {
  it('switches at once and slides the new content in when the tabs have no neighbour page', () => {
    const onSelect = vi.fn();
    render(<SwipeTabs tabs={TABS} active={0} onSelect={onSelect} swipeable />);

    fireEvent.click(screen.getByRole('tab', { name: 'Two' }));

    expect(onSelect).toHaveBeenCalledWith(1);
    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('slides the live neighbour page in and only then switches', () => {
    const onSelect = vi.fn();
    pane = document.createElement('div');
    page.appendChild(pane);
    setSwipeGhost(document.createElement('div'));
    render(
      <SwipeTabs
        tabs={TABS}
        active={0}
        onSelect={onSelect}
        swipeable
        peekFor={peekFor}
      />,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Two' }));

    expect(onSelect).not.toHaveBeenCalled();
    expect(pane.dataset.peek).toBe('true');

    vi.advanceTimersByTime(TAB_SETTLE_MS);

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(1);
    expect(pane.dataset.peek).toBeUndefined();
  });

  it('does not animate when the tabs are not swipeable', () => {
    const onSelect = vi.fn();
    render(<SwipeTabs tabs={TABS} active={0} onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Two' }));

    expect(onSelect).toHaveBeenCalledWith(1);
    expect(animate).not.toHaveBeenCalled();
  });

  it('runs the active-tab handler instead of sliding when the open tab is tapped', () => {
    const onSelect = vi.fn();
    const onActiveClick = vi.fn();
    render(
      <SwipeTabs tabs={TABS} active={0} onSelect={onSelect} onActiveClick={onActiveClick} swipeable />,
    );

    fireEvent.click(screen.getByRole('tab', { name: 'One' }));

    expect(onActiveClick).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
    expect(animate).not.toHaveBeenCalled();
  });
});
