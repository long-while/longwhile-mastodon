import IntersectionObserverWrapper from '../intersection_observer_wrapper';

class FakeObserver {
  static instances: FakeObserver[] = [];
  observed = new Set<Element>();

  constructor(public callback: IntersectionObserverCallback) {
    FakeObserver.instances.push(this);
  }

  observe(node: Element) {
    this.observed.add(node);
  }

  unobserve(node: Element) {
    this.observed.delete(node);
  }

  disconnect() {
    this.observed.clear();
  }
}

const node = (id: string) => {
  const el = document.createElement('article');
  el.setAttribute('data-id', id);
  return el;
};

describe('IntersectionObserverWrapper pause/resume', () => {
  beforeEach(() => {
    FakeObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const setup = () => {
    const wrapper = new IntersectionObserverWrapper();
    wrapper.connect({});
    const [observer] = FakeObserver.instances;
    if (!observer) throw new Error('no observer');
    return { wrapper, observer };
  };

  it('stops observing on pause and observes every node again on resume', () => {
    const { wrapper, observer } = setup();
    wrapper.observe('1', node('1'), vi.fn());
    wrapper.observe('2', node('2'), vi.fn());

    wrapper.pause();
    expect(observer.observed.size).toBe(0);

    wrapper.resume();
    expect(observer.observed.size).toBe(2);
  });

  it('only remembers nodes that mount while paused', () => {
    const { wrapper, observer } = setup();
    wrapper.pause();

    wrapper.observe('3', node('3'), vi.fn());
    expect(observer.observed.size).toBe(0);

    wrapper.resume();
    expect(observer.observed.size).toBe(1);
  });

  it('forgets nodes that unmount while paused', () => {
    const { wrapper, observer } = setup();
    const first = node('1');
    wrapper.observe('1', first, vi.fn());
    wrapper.observe('2', node('2'), vi.fn());
    wrapper.pause();

    wrapper.unobserve('1', first);
    wrapper.resume();

    expect(observer.observed.size).toBe(1);
  });

  it('does nothing when resumed without being paused', () => {
    const { wrapper, observer } = setup();
    wrapper.observe('1', node('1'), vi.fn());

    wrapper.resume();

    expect(observer.observed.size).toBe(1);
  });
});
