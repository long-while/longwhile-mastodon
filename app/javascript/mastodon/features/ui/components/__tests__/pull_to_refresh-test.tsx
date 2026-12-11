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

  it('starts from zero on the frame the pull direction is decided', () => {
    unregister = registerPullRefresh(() => Promise.resolve());

    fire('touchstart', [{ x: 100, y: 100 }], page);
    fire('touchmove', [{ x: 100, y: 112 }], page);

    expect(page.style.transform).toBe('');

    fire('touchmove', [{ x: 100, y: 152 }], page);

    expect(page.style.transform).toMatch(/^translate3d\(0, [\d.]+px, 0\)$/);
  });

  it('promotes the list to its own layer on touch and drops it when no pull happens', () => {
    unregister = registerPullRefresh(() => Promise.resolve());

    fire('touchstart', [{ x: 100, y: 100 }], page);
    expect(page.style.willChange).toBe('transform');

    fire('touchend', [], page);
    expect(page.style.willChange).toBe('');
  });

  it('shows what was fetched only after the list is back in place', async () => {
    const commit = vi.fn();
    unregister = registerPullRefresh(() => Promise.resolve(commit));

    pullDown(400);
    fire('touchend', [], page);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(commit).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(page.style.transform).toBe('');
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it('still shows what was fetched when the hold is cut short by navigation', async () => {
    let finish: () => void = () => undefined;
    const commit = vi.fn();
    unregister = registerPullRefresh(
      () =>
        new Promise<() => void>((resolve) => {
          finish = () => {
            resolve(commit);
          };
        }),
    );

    pullDown(400);
    fire('touchend', [], page);
    act(() => {
      navigate?.('/elsewhere');
    });

    await act(async () => {
      finish();
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(commit).toHaveBeenCalledTimes(1);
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
    expect(page.style.transform).toBe('translate3d(0, 50px, 0)');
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

  it('moves only the list, turns the arrow past the threshold and lays a filler above the list', () => {
    unregister = registerPullRefresh(() => Promise.resolve());

    pullDown(60);
    expect(page.classList).toContain('columns-area--pulling');
    expect(spinner()?.classList).toContain('pull-to-refresh-inline--visible');
    expect(spinner()?.classList).not.toContain('pull-to-refresh-inline--armed');

    fire('touchmove', [{ x: 100, y: 500 }], page);
    expect(spinner()?.classList).toContain('pull-to-refresh-inline--armed');

    const distance = parseFloat(page.style.transform.split(',')[1] ?? '');
    expect(spinner()?.style.getPropertyValue('--lw-pull-y')).toBe(
      `${distance - 24}px`,
    );

    fire('touchmove', [{ x: 100, y: 150 }], page);
    expect(spinner()?.classList).not.toContain('pull-to-refresh-inline--armed');
  });

  it('removes the filler once the list is back in place', async () => {
    unregister = registerPullRefresh(() => Promise.resolve());

    pullDown(60);
    fire('touchend', [], page);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(page.classList).not.toContain('columns-area--pulling');
    expect(page.style.transform).toBe('');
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

    expect(page.style.transform).toBe('translate3d(0, 50px, 0)');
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
    expect(page.style.transform).toBe('translate3d(0, 50px, 0)');

    act(() => {
      navigate?.('/notifications');
    });

    expect(page.style.transform).toBe('');
    expect(spinner()?.classList).not.toContain(
      'pull-to-refresh-inline--refreshing',
    );
  });
});
