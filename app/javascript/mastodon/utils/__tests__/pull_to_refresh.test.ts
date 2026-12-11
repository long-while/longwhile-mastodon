import {
  PULL_THRESHOLD,
  canStartPull,
  currentPullRefresh,
  pullDistance,
  registerPullRefresh,
  runRefresh,
} from '../pull_to_refresh';

describe('pullDistance', () => {
  const height = 800;

  it('does not move for an upward drag', () => {
    expect(pullDistance(-40, height)).toBe(0);
    expect(pullDistance(0, height)).toBe(0);
  });

  it('follows the iOS rubber band', () => {
    // (1 - 1 / (x * 0.55 / h + 1)) * h
    expect(pullDistance(100, height)).toBeCloseTo(51.5, 1);
    expect(pullDistance(400, height)).toBeCloseTo(172.5, 1);
  });

  it('gets heavier the further it is pulled and never reaches the screen height', () => {
    const first = pullDistance(50, height);
    const second = pullDistance(100, height) - first;

    expect(second).toBeLessThan(first);
    expect(pullDistance(1_000_000, height)).toBeLessThan(height);
  });

  it('arms after about a 100px drag on a phone', () => {
    expect(pullDistance(90, height)).toBeLessThan(PULL_THRESHOLD);
    expect(pullDistance(110, height)).toBeGreaterThan(PULL_THRESHOLD);
  });
});

describe('canStartPull', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.body.className = '';
    window.scrollY = 0;
  });

  const mount = (html: string) => {
    document.body.innerHTML = html;
    return document.getElementById('target');
  };

  it('starts on the timeline when the page is at the top', () => {
    expect(canStartPull(mount('<div class="status" id="target"></div>'))).toBe(
      true,
    );
  });

  it('does not start once the page is scrolled', () => {
    const target = mount('<div id="target"></div>');
    window.scrollY = 120;

    expect(canStartPull(target)).toBe(false);
  });

  it('does not start while the drawer or a tab swipe moves the page', () => {
    const target = mount('<div id="target"></div>');

    ['lw-drawer-active', 'lw-tab-swiping'].forEach((name) => {
      document.documentElement.classList.add(name);
      expect(canStartPull(target)).toBe(false);
      document.documentElement.classList.remove(name);
    });
    expect(canStartPull(target)).toBe(true);
  });

  it('does not start inside the drawer, a modal or the chat room', () => {
    expect(
      canStartPull(
        mount(
          '<div class="navigation-panel__container"><a id="target"></a></div>',
        ),
      ),
    ).toBe(false);
    expect(
      canStartPull(mount('<div class="lw-modal"><p id="target"></p></div>')),
    ).toBe(false);
    expect(
      canStartPull(mount('<div class="dm-room"><p id="target"></p></div>')),
    ).toBe(false);
  });

  it('does not start while a media modal locks the page', () => {
    const target = mount('<div id="target"></div>');
    document.body.classList.add('with-modals--active');

    expect(canStartPull(target)).toBe(false);
  });

  it('does not steal the drag that scrolls an inner list back up', () => {
    const target = mount(
      '<div id="list" style="overflow-y: auto"><p id="target"></p></div>',
    );
    const list = document.getElementById('list');
    if (list) Object.defineProperty(list, 'scrollTop', { value: 50 });

    expect(canStartPull(target)).toBe(false);
  });
});

describe('inline refresh registry', () => {
  it('uses the latest registered refresher and restores the previous one', () => {
    const a = vi.fn(() => Promise.resolve());
    const b = vi.fn(() => Promise.resolve());
    const offA = registerPullRefresh(a);
    const offB = registerPullRefresh(b);

    expect(currentPullRefresh()).toBe(b);
    offB();
    expect(currentPullRefresh()).toBe(a);
    offA();
    expect(currentPullRefresh()).toBeNull();
  });

  it('hands back the commit step a refresher returns', async () => {
    const commit = vi.fn();

    await expect(runRefresh(() => Promise.resolve(commit), 0)).resolves.toBe(
      commit,
    );
    await expect(runRefresh(() => Promise.resolve(), 0)).resolves.toBeNull();
    await expect(
      runRefresh(() => Promise.reject(new Error('offline')), 0),
    ).resolves.toBeNull();
  });

  it('keeps spinning for the minimum time and survives a failed refresh', async () => {
    vi.useFakeTimers();
    let done = false;
    const run = runRefresh(() => Promise.reject(new Error('offline')), 500).then(
      () => {
        done = true;
      },
    );

    await vi.advanceTimersByTimeAsync(499);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await run;
    expect(done).toBe(true);
    vi.useRealTimers();
  });
});
