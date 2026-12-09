import {
  installAppZoomLock,
  lockedViewportContent,
  ZOOM_LOCKED_CLASS,
} from '../app_zoom_lock';

const BASE = 'width=device-width, initial-scale=1, viewport-fit=cover';

describe('lockedViewportContent', () => {
  it('adds the zoom lock to the existing viewport', () => {
    expect(lockedViewportContent(BASE)).toBe(
      `${BASE}, maximum-scale=1, user-scalable=no`,
    );
  });

  it('replaces an earlier scale limit instead of repeating it', () => {
    expect(
      lockedViewportContent('width=device-width, maximum-scale=5, user-scalable=yes'),
    ).toBe('width=device-width, maximum-scale=1, user-scalable=no');
  });
});

describe('installAppZoomLock', () => {
  let meta: HTMLMetaElement;

  beforeEach(() => {
    meta = document.createElement('meta');
    meta.name = 'viewport';
    meta.content = BASE;
    document.head.appendChild(meta);
  });

  afterEach(() => {
    meta.remove();
    Reflect.deleteProperty(window.navigator, 'standalone');
  });

  it('leaves the browser alone', () => {
    expect(installAppZoomLock()).toBeNull();
    expect(meta.content).toBe(BASE);
    expect(document.documentElement.classList.contains(ZOOM_LOCKED_CLASS)).toBe(
      false,
    );
  });

  it('locks zoom in the home screen app and blocks the iOS pinch gesture', () => {
    Object.defineProperty(window.navigator, 'standalone', {
      configurable: true,
      value: true,
    });

    const release = installAppZoomLock();
    expect(meta.content).toContain('user-scalable=no');
    expect(document.documentElement.classList.contains(ZOOM_LOCKED_CLASS)).toBe(
      true,
    );

    const pinch = new Event('gesturestart', { cancelable: true });
    document.dispatchEvent(pinch);
    expect(pinch.defaultPrevented).toBe(true);

    release?.();
    expect(meta.content).toBe(BASE);
  });
});
