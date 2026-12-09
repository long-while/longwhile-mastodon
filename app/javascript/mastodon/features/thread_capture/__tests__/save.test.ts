import { deliverFiles, isAppleMobile } from '../save';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const IPAD_AS_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

const file = () =>
  new File(['png'], 'longwhile-thread-1.png', { type: 'image/png' });

const setNavigator = (props: {
  userAgent: string;
  maxTouchPoints?: number;
  share?: (data: ShareData) => Promise<void>;
  canShare?: (data: ShareData) => boolean;
}) => {
  Object.defineProperty(navigator, 'userAgent', {
    value: props.userAgent,
    configurable: true,
  });
  Object.defineProperty(navigator, 'maxTouchPoints', {
    value: props.maxTouchPoints ?? 0,
    configurable: true,
  });
  Object.defineProperty(navigator, 'share', {
    value: props.share,
    configurable: true,
  });
  Object.defineProperty(navigator, 'canShare', {
    value: props.canShare,
    configurable: true,
  });
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('isAppleMobile', () => {
  it('knows iPhones and iPads that call themselves Macs', () => {
    setNavigator({ userAgent: IPHONE });
    expect(isAppleMobile()).toBe(true);

    setNavigator({ userAgent: IPAD_AS_MAC, maxTouchPoints: 5 });
    expect(isAppleMobile()).toBe(true);

    setNavigator({ userAgent: IPAD_AS_MAC, maxTouchPoints: 0 });
    expect(isAppleMobile()).toBe(false);
  });
});

describe('deliverFiles', () => {
  it('downloads on desktop and Android, even when sharing is possible', async () => {
    const share = vi.fn(() => Promise.resolve());
    setNavigator({ userAgent: DESKTOP, share, canShare: () => true });
    const createObjectURL = vi.fn(() => 'blob:capture');
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    await expect(deliverFiles([file()])).resolves.toBe('downloaded');
    expect(share).not.toHaveBeenCalled();
    expect(click).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('opens the share sheet on iOS', async () => {
    const share = vi.fn(() => Promise.resolve());
    setNavigator({ userAgent: IPHONE, share, canShare: () => true });

    await expect(deliverFiles([file()])).resolves.toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [expect.any(File)] });
  });

  it('asks for a fresh tap when the gesture has expired', async () => {
    setNavigator({
      userAgent: IPHONE,
      share: () => Promise.reject(new DOMException('no', 'NotAllowedError')),
      canShare: () => true,
    });

    await expect(deliverFiles([file()])).resolves.toBe('needs-gesture');
  });

  it('treats closing the share sheet as a cancel', async () => {
    setNavigator({
      userAgent: IPHONE,
      share: () => Promise.reject(new DOMException('no', 'AbortError')),
      canShare: () => true,
    });

    await expect(deliverFiles([file()])).resolves.toBe('cancelled');
  });

  it('falls back to showing the image when files cannot be shared', async () => {
    setNavigator({ userAgent: IPHONE, canShare: () => false });

    await expect(deliverFiles([file()])).resolves.toBe('fallback');
  });
});
