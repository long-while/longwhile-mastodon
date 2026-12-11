import { useRef } from 'react';

import { act, render } from '@testing-library/react';

import {
  BAR_MOVED_CLASS,
  DIMMED_CLASS,
  FOLLOW_CLASS,
  HIDDEN_CLASS,
  MOVED_CLASS,
  isTextEntryFocused,
  SETTLE_AFTER_IDLE_MS,
  nextFollowState,
  nextHeaderState,
  settledOffset,
  usableDistance,
  useDimOnScroll,
  useHideOnScroll,
} from '../useHideOnScroll';

const HEADER = 96;
const start = { lastY: 0, down: 0, up: 0, hidden: false };

const scrollThrough = (ys: number[]) =>
  ys.reduce((state, y) => nextHeaderState(state, y, HEADER), start);

describe('nextHeaderState', () => {
  it('stays visible near the top', () => {
    expect(scrollThrough([40, 90]).hidden).toBe(false);
  });

  it('ignores a tiny nudge down but hides after a real scroll down', () => {
    expect(scrollThrough([200, 205]).hidden).toBe(true);
    expect(scrollThrough([200, 400, 405]).hidden).toBe(true);
    expect(nextHeaderState({ ...start, lastY: 300 }, 304, HEADER).hidden).toBe(
      false,
    );
  });

  it('needs a good scroll up to come back', () => {
    const hidden = scrollThrough([500, 1000]);

    expect(nextHeaderState(hidden, 900, HEADER).hidden).toBe(true);
    expect(nextHeaderState(hidden, 850, HEADER).hidden).toBe(false);
  });

  it('starts counting again when the direction changes', () => {
    expect(scrollThrough([500, 1000, 900, 910, 810]).hidden).toBe(true);
  });

  it('always shows again once back near the top', () => {
    expect(scrollThrough([500, 1000, 50]).hidden).toBe(false);
  });
});

const Header = () => {
  const ref = useRef<HTMLSpanElement>(null);
  useHideOnScroll(ref, true);
  return (
    <div className='tabs-bar__wrapper'>
      <h1 className='column-header'>
        <span ref={ref} />
      </h1>
    </div>
  );
};

const HeaderWithTabs = () => {
  const ref = useRef<HTMLSpanElement>(null);
  useHideOnScroll(ref, true);
  return (
    <div className='tabs-bar__wrapper'>
      <h1 className='column-header'>
        <span ref={ref} />
      </h1>
      <div className='lw-tabs lw-tabs--bar' />
    </div>
  );
};

const Bar = () => {
  const ref = useRef<HTMLDivElement>(null);
  useDimOnScroll(ref);
  return <div className='ui__navigation-bar' ref={ref} />;
};

let frames: FrameRequestCallback[] = [];

const scrollTo = (y: number) => {
  act(() => {
    Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
    window.dispatchEvent(new Event('scroll'));
    const due = frames;
    frames = [];
    due.forEach((cb) => {
      cb(0);
    });
  });
};

describe('useHideOnScroll / useDimOnScroll', () => {
  beforeEach(() => {
    frames = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb);
      return frames.length;
    });
    scrollTo(0);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('slides the header away on the way down and back on a good scroll up', () => {
    const { container } = render(<Header />);
    const wrapper = container.querySelector('.tabs-bar__wrapper');

    scrollTo(600);
    expect(wrapper?.classList.contains(HIDDEN_CLASS)).toBe(true);

    scrollTo(550);
    expect(wrapper?.classList.contains(HIDDEN_CLASS)).toBe(true);

    scrollTo(300);
    expect(wrapper?.classList.contains(HIDDEN_CLASS)).toBe(false);
  });

  it('dims the bottom bar while scrolling down', () => {
    const { container } = render(<Bar />);
    const bar = container.querySelector('.ui__navigation-bar');

    scrollTo(600);
    expect(bar?.classList.contains(DIMMED_CLASS)).toBe(true);

    scrollTo(0);
    expect(bar?.classList.contains(DIMMED_CLASS)).toBe(false);
  });

  it('keeps the header while typing, when iOS scrolls the page to show the field', () => {
    const { container } = render(<Header />);
    const wrapper = container.querySelector('.tabs-bar__wrapper');
    const field = document.createElement('textarea');
    document.body.appendChild(field);
    field.focus();

    scrollTo(600);
    expect(wrapper?.classList.contains(HIDDEN_CLASS)).toBe(false);

    field.blur();
    scrollTo(1200);
    expect(wrapper?.classList.contains(HIDDEN_CLASS)).toBe(true);
    field.remove();
  });

  it('does not leave the header hidden for the next screen', () => {
    const { container, unmount } = render(<Header />);
    const wrapper = container.querySelector('.tabs-bar__wrapper');

    scrollTo(600);
    const stillAttached = wrapper;
    unmount();

    expect(stillAttached?.classList.contains(HIDDEN_CLASS)).toBe(false);
  });
});

const DISTANCE = 100;
const follow = (ys: number[], from = { lastY: 0, offset: 0 }) =>
  ys.reduce((state, y) => nextFollowState(state, y, DISTANCE), from);

describe('nextFollowState', () => {
  it('moves exactly as far as the page scrolled, within the bar height', () => {
    expect(follow([500, 530]).offset).toBe(DISTANCE);
    expect(follow([500, 530, 510]).offset).toBe(80);
    expect(follow([500, 530, 510, 505]).offset).toBe(75);
  });

  it('never hides more than the page has scrolled, so the top always shows it', () => {
    expect(follow([30]).offset).toBe(30);
    expect(follow([500, 530, 0]).offset).toBe(0);
  });
});

describe('settledOffset', () => {
  it('snaps a half-shown bar to hidden and leaves a fully shown one alone', () => {
    expect(settledOffset(40, 600, DISTANCE)).toBe(DISTANCE);
    expect(settledOffset(0, 600, DISTANCE)).toBe(0);
  });

  it('near the top hides only as far as it can', () => {
    expect(settledOffset(20, 60, DISTANCE)).toBe(60);
  });
});

describe('usableDistance', () => {
  it('keeps the bars still on a page too short to hide them fully', () => {
    expect(usableDistance(100, 99)).toBe(0);
    expect(usableDistance(100, 100)).toBe(100);
  });
});

describe('in the home screen app', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(window.navigator, 'standalone', {
      configurable: true,
      value: true,
    });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      value: 10000,
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(
      DISTANCE + 1,
    );
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        const bottom = this.classList.contains('lw-tabs--bar')
          ? DISTANCE + 51
          : DISTANCE + 1;
        return { top: 0, bottom } as DOMRect;
      },
    );
    frames = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      frames.push(cb);
      return frames.length;
    });
    scrollTo(0);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Reflect.deleteProperty(window.navigator, 'standalone');
    Reflect.deleteProperty(document.documentElement, 'scrollHeight');
  });

  it('slides the header with the finger and fades its contents', () => {
    const { container } = render(<Header />);
    const wrapper = container.querySelector<HTMLElement>('.tabs-bar__wrapper');

    scrollTo(500);
    scrollTo(450);
    expect(wrapper?.classList.contains(HIDDEN_CLASS)).toBe(false);
    expect(wrapper?.classList.contains(FOLLOW_CLASS)).toBe(true);
    expect(wrapper?.classList.contains(MOVED_CLASS)).toBe(true);
    expect(wrapper?.style.getPropertyValue('--lw-follow-offset')).toBe('50px');
    expect(wrapper?.style.getPropertyValue('--lw-follow-progress')).toBe('0.5');
  });

  it('carries a tab row appended under the header along with it', () => {
    const { container } = render(<HeaderWithTabs />);
    const wrapper = container.querySelector<HTMLElement>('.tabs-bar__wrapper');

    scrollTo(500);
    expect(wrapper?.style.getPropertyValue('--lw-follow-offset')).toBe(
      `${DISTANCE + 50}px`,
    );
  });

  it('snaps to hidden once the finger is lifted and scrolling stops', () => {
    const { container } = render(<Header />);
    const wrapper = container.querySelector<HTMLElement>('.tabs-bar__wrapper');

    scrollTo(500);
    act(() => {
      window.dispatchEvent(new Event('touchstart'));
    });
    scrollTo(470);
    act(() => {
      vi.advanceTimersByTime(SETTLE_AFTER_IDLE_MS * 2);
    });
    expect(wrapper?.style.getPropertyValue('--lw-follow-offset')).toBe('70px');

    act(() => {
      window.dispatchEvent(
        Object.assign(new Event('touchend'), { touches: [] }),
      );
      vi.advanceTimersByTime(SETTLE_AFTER_IDLE_MS);
    });
    expect(wrapper?.style.getPropertyValue('--lw-follow-offset')).toBe(
      `${DISTANCE}px`,
    );
  });

  it('leaves the header alone when the page is too short to hide it', () => {
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      value: window.innerHeight + 60,
    });
    const { container } = render(<Header />);
    const wrapper = container.querySelector<HTMLElement>('.tabs-bar__wrapper');

    scrollTo(60);
    act(() => {
      vi.advanceTimersByTime(SETTLE_AFTER_IDLE_MS * 2);
    });
    expect(wrapper?.style.getPropertyValue('--lw-follow-offset')).toBe('0px');
    expect(wrapper?.classList.contains(MOVED_CLASS)).toBe(false);
  });

  it('moves the bottom bar instead of dimming it', () => {
    const { container, unmount } = render(<Bar />);
    const bar = container.querySelector('.ui__navigation-bar');

    scrollTo(600);
    expect(bar?.classList.contains(DIMMED_CLASS)).toBe(false);
    expect(document.body.classList.contains(BAR_MOVED_CLASS)).toBe(true);
    expect(document.body.style.getPropertyValue('--lw-bar-offset')).toBe(
      `${DISTANCE + 1}px`,
    );

    unmount();
    expect(document.body.classList.contains(BAR_MOVED_CLASS)).toBe(false);
  });
});

describe('isTextEntryFocused', () => {
  it('counts text fields and editable areas, not buttons or checkboxes', () => {
    const text = document.createElement('input');
    const box = document.createElement('input');
    box.type = 'checkbox';
    const area = document.createElement('textarea');
    const button = document.createElement('button');

    expect(isTextEntryFocused(text)).toBe(true);
    expect(isTextEntryFocused(area)).toBe(true);
    expect(isTextEntryFocused(box)).toBe(false);
    expect(isTextEntryFocused(button)).toBeFalsy();
    expect(isTextEntryFocused(null)).toBe(false);
  });
});
