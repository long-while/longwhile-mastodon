import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NAVIGATE_REQUEST as SW_NAVIGATE_REQUEST } from 'mastodon/service_worker/open_url';

import { NAVIGATE_REQUEST, toAppPath } from '../sw_navigation';

type MessageHandler = (event: Event) => void;

const ORIGIN = 'https://longwhile.test';

const createServiceWorkerContainer = () => {
  const handlers: MessageHandler[] = [];

  return {
    handlers,
    addEventListener: vi.fn((type: string, handler: MessageHandler) => {
      if (type === 'message') handlers.push(handler);
    }),
  };
};

const loadModule = async () => {
  vi.resetModules();
  return import('../sw_navigation');
};

const send = (
  container: ReturnType<typeof createServiceWorkerContainer>,
  data: unknown,
) => {
  const port = { postMessage: vi.fn() };
  const event = Object.assign(new Event('message'), { data, ports: [port] });
  container.handlers.forEach((handler) => {
    handler(event);
  });
  return port;
};

describe('toAppPath', () => {
  it('keeps app paths with their query and hash', () => {
    expect(toAppPath('/messages/7?x=1#m', ORIGIN)).toBe('/messages/7?x=1#m');
    expect(toAppPath(`${ORIGIN}/@bob/99`, ORIGIN)).toBe('/@bob/99');
  });

  it('rejects other origins, server-rendered pages and junk', () => {
    expect(toAppPath('https://evil.test/home', ORIGIN)).toBeNull();
    expect(toAppPath('//evil.test/home', ORIGIN)).toBeNull();
    expect(toAppPath('/settings/preferences', ORIGIN)).toBeNull();
    expect(toAppPath('/admin', ORIGIN)).toBeNull();
    expect(toAppPath('', ORIGIN)).toBeNull();
    expect(toAppPath(42, ORIGIN)).toBeNull();
  });

  it('does not mistake an app path that only starts like a server page', () => {
    expect(toAppPath('/settingsx', ORIGIN)).toBe('/settingsx');
  });

  it('speaks the same message type as the service worker', () => {
    expect(NAVIGATE_REQUEST).toBe(SW_NAVIGATE_REQUEST);
  });
});

describe('installServiceWorkerNavigation', () => {
  let container: ReturnType<typeof createServiceWorkerContainer>;

  beforeEach(() => {
    container = createServiceWorkerContainer();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: container,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('routes to the path and acknowledges', async () => {
    const navigate = vi.fn();
    const { installServiceWorkerNavigation } = await loadModule();

    installServiceWorkerNavigation(navigate);
    const port = send(container, {
      type: NAVIGATE_REQUEST,
      path: '/messages/7',
    });

    expect(port.postMessage).toHaveBeenCalledWith({ ok: true });
    expect(navigate).toHaveBeenCalledWith('/messages/7');
  });

  it('declines a server-rendered page so the worker reloads instead', async () => {
    const navigate = vi.fn();
    const { installServiceWorkerNavigation } = await loadModule();

    installServiceWorkerNavigation(navigate);
    const port = send(container, { type: NAVIGATE_REQUEST, path: '/settings' });

    expect(port.postMessage).toHaveBeenCalledWith({ ok: false });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('hands a notification for another account over instead of opening its path here', async () => {
    const navigate = vi.fn();
    const onOtherAccount = vi.fn();
    const { installServiceWorkerNavigation } = await loadModule();

    installServiceWorkerNavigation(navigate, {
      currentAccountId: () => '1',
      onOtherAccount,
    });
    const port = send(container, {
      type: NAVIGATE_REQUEST,
      path: '/@bob/5',
      accountId: '2',
    });

    expect(port.postMessage).toHaveBeenCalledWith({ ok: true });
    expect(navigate).not.toHaveBeenCalled();
    expect(onOtherAccount).toHaveBeenCalledWith('2', '/@bob/5');
  });

  it('routes normally when the notification is for the current account', async () => {
    const navigate = vi.fn();
    const onOtherAccount = vi.fn();
    const { installServiceWorkerNavigation } = await loadModule();

    installServiceWorkerNavigation(navigate, {
      currentAccountId: () => '1',
      onOtherAccount,
    });
    send(container, {
      type: NAVIGATE_REQUEST,
      path: '/@bob/5',
      accountId: '1',
    });

    expect(navigate).toHaveBeenCalledWith('/@bob/5');
    expect(onOtherAccount).not.toHaveBeenCalled();
  });

  it('ignores other messages', async () => {
    const navigate = vi.fn();
    const { installServiceWorkerNavigation } = await loadModule();

    installServiceWorkerNavigation(navigate);
    const port = send(container, { type: 'ma:presence?' });

    expect(port.postMessage).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
