import { act, fireEvent, render, screen } from '@testing-library/react';

import { SwipeDismissItem } from '../swipe_dismiss_item';

const WIDTH = 390;

const renderItem = (onDismiss = vi.fn()) => {
  render(
    <SwipeDismissItem label='대기 해제' onDismiss={onDismiss}>
      <a href='/statuses/1'>글</a>
    </SwipeDismissItem>,
  );

  const content = screen.getByRole('link').parentElement;
  if (!content) throw new Error('the swipe wrapper is missing');

  return { content, onDismiss };
};

const touch = (
  type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel',
  target: Element,
  x: number,
  y: number,
  extra: Record<string, unknown> = {},
) => {
  fireEvent[type](target, {
    pointerId: 1,
    pointerType: 'touch',
    isPrimary: true,
    clientX: x,
    clientY: y,
    ...extra,
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: WIDTH,
  });
  Element.prototype.setPointerCapture = vi.fn();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    width: WIDTH,
    height: 100,
    top: 0,
    left: 0,
    right: WIDTH,
    bottom: 100,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('<SwipeDismissItem />', () => {
  it('dismisses after a long leftward swipe', async () => {
    const { content, onDismiss } = renderItem();

    touch('pointerDown', content, 300, 50);
    touch('pointerMove', content, 280, 52);
    touch('pointerMove', content, 100, 55);
    expect(content.style.transform).toBe('translateX(-200px)');
    touch('pointerUp', content, 100, 55);

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('snaps back after a short swipe', async () => {
    const { content, onDismiss } = renderItem();

    touch('pointerDown', content, 300, 50);
    touch('pointerMove', content, 285, 50);
    touch('pointerMove', content, 270, 50);
    touch('pointerUp', content, 270, 50);

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(onDismiss).not.toHaveBeenCalled();
    expect(content.style.transform).toBe('');
  });

  it('leaves vertical scrolling alone', async () => {
    const { content, onDismiss } = renderItem();

    touch('pointerDown', content, 300, 50);
    touch('pointerMove', content, 295, 90);
    touch('pointerMove', content, 100, 300);
    touch('pointerUp', content, 100, 300);

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(content.style.transform).toBe('');
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('ignores touches from the iOS back-gesture edge', async () => {
    const { content, onDismiss } = renderItem();

    touch('pointerDown', content, 10, 50);
    touch('pointerMove', content, 5, 50);
    touch('pointerUp', content, 5, 50);

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('ignores the mouse — it has the button', async () => {
    const { content, onDismiss } = renderItem();

    touch('pointerDown', content, 300, 50, { pointerType: 'mouse' });
    touch('pointerMove', content, 50, 50, { pointerType: 'mouse' });
    touch('pointerUp', content, 50, 50, { pointerType: 'mouse' });

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(content.style.transform).toBe('');
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('does not dismiss when the browser cancels the touch', async () => {
    const { content, onDismiss } = renderItem();

    touch('pointerDown', content, 300, 50);
    touch('pointerMove', content, 280, 50);
    touch('pointerMove', content, 50, 50);
    touch('pointerCancel', content, 50, 50);

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('swallows the click that follows a swipe', () => {
    const { content } = renderItem();
    const onClick = vi.fn();
    screen.getByRole('link').addEventListener('click', onClick);

    touch('pointerDown', content, 300, 50);
    touch('pointerMove', content, 270, 50);
    touch('pointerUp', content, 270, 50);
    fireEvent.click(screen.getByRole('link'));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('keeps the revealed label out of the accessibility tree', () => {
    renderItem();

    expect(
      screen.getByText('대기 해제').parentElement?.getAttribute('aria-hidden'),
    ).toBe('true');
  });
});
