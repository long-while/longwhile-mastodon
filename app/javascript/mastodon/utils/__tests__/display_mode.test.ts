import { isStandaloneDisplay } from '../display_mode';

const setStandalone = (standalone: boolean) => {
  Object.defineProperty(window.navigator, 'standalone', {
    configurable: true,
    value: standalone,
  });
  window.matchMedia = vi.fn(() => ({ matches: false })) as never;
};

describe('isStandaloneDisplay', () => {
  afterEach(() => {
    Reflect.deleteProperty(window.navigator, 'standalone');
  });

  it('is false in the browser', () => {
    setStandalone(false);

    expect(isStandaloneDisplay()).toBe(false);
  });

  it('is true in the iOS home screen app', () => {
    setStandalone(true);

    expect(isStandaloneDisplay()).toBe(true);
  });
});
