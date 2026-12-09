import { useHistory } from 'react-router-dom';

import { act, render } from 'mastodon/test_helpers';
import { registerPullRefresh } from 'mastodon/utils/pull_to_refresh';

import { PullToRefresh } from '../pull_to_refresh';

interface Point {
  x: number;
  y: number;
}

const fire = (type: string, points: Point[], target: EventTarget) => {
  const event = new Event(type, { bubbles: true });
  Object.defineProperty(event, 'touches', {
    value: points.map(({ x, y }) => ({ clientX: x, clientY: y })),
  });
  act(() => {
    target.dispatchEvent(event);
  });
};

let page: HTMLElement;
let navigate: ((path: string) => void) | null = null;

const Navigator: React.FC = () => {
  const history = useHistory();
  navigate = (path) => {
    history.push(path);
  };
  return null;
};

const pullDown = (to: number) => {
  fire('touchstart', [{ x: 100, y: 100 }], page);
  fire('touchmove', [{ x: 100, y: 110 }], page);
  fire('touchmove', [{ x: 100, y: 100 + to }], page);
};

const spinner = () =>
  document.querySelector<HTMLElement>('.pull-to-refresh-inline');

describe('<PullToRefresh /> inline (X style)', () => {
  let unregister: (() => void) | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    page = document.createElement('div');
    page.className = 'columns-area--mobile';
    document.body.appendChild(page);
    render(
      <>
        <Navigator />
        <PullToRefresh />
      </>,
    );
  });

  afterEach(() => {
    unregister?.();
    unregister = null;
    page.remove();
    vi.useRealTimers();
  });

  it('holds the list down while refreshing and clears the transform afterwards', async () => {
    let finish: () => void = () => undefined;
    const refresh = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    unregister = registerPullRefresh(refresh);

    pullDown(400);
    fire('touchend', [], page);

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(page.style.transform).toBe('translate3d(0, 58px, 0)');
    expect(spinner()?.classList).toContain(
      'pull-to-refresh-inline--refreshing',
    );

    await act(async () => {
      finish();
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(page.style.transform).toBe('');
    expect(spinner()?.classList).not.toContain(
      'pull-to-refresh-inline--visible',
    );
  });

  it('does not let an earlier cancelled pull clear a refresh that is spinning', async () => {
    const refresh = vi.fn(() => new Promise<void>(() => undefined));
    unregister = registerPullRefresh(refresh);

    pullDown(60);
    fire('touchend', [], page);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    pullDown(400);
    fire('touchend', [], page);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });

    expect(page.style.transform).toBe('translate3d(0, 58px, 0)');
    expect(spinner()?.classList).toContain(
      'pull-to-refresh-inline--refreshing',
    );
  });

  it('puts the list back when a second finger lands mid-pull', () => {
    unregister = registerPullRefresh(() => Promise.resolve());

    pullDown(80);
    expect(page.style.transform).not.toBe('');

    fire(
      'touchstart',
      [
        { x: 100, y: 180 },
        { x: 200, y: 200 },
      ],
      page,
    );

    expect(page.style.transform).toBe('');
  });

  it('lifts the list right away when the screen changes during a refresh', () => {
    unregister = registerPullRefresh(() => new Promise<void>(() => undefined));

    pullDown(400);
    fire('touchend', [], page);
    expect(page.style.transform).toBe('translate3d(0, 58px, 0)');

    act(() => {
      navigate?.('/notifications');
    });

    expect(page.style.transform).toBe('');
    expect(spinner()?.classList).not.toContain(
      'pull-to-refresh-inline--refreshing',
    );
  });
});
