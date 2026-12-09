import { describe, expect, it, vi } from 'vitest';

import { NAVIGATE_REQUEST, openUrl, withPushTarget } from '../open_url';

const windowClient = ({ reply, focused = true, navigate = true } = {}) => {
  const client = {
    focused,
    visibilityState: 'visible',
    focus: vi.fn(() => Promise.resolve(client)),
    postMessage: vi.fn((message, [port]) => {
      if (reply !== undefined) port.postMessage(reply);
    }),
  };

  if (navigate) client.navigate = vi.fn(() => Promise.resolve(client));
  return client;
};

const clientsWith = (list) => ({
  matchAll: vi.fn(() => Promise.resolve(list)),
  openWindow: vi.fn(() => Promise.resolve()),
});

describe('openUrl', () => {
  it('looks at windows the worker does not control too', async () => {
    const clients = clientsWith([windowClient({ reply: { ok: true } })]);

    await openUrl(clients, '/messages/1');

    expect(clients.matchAll).toHaveBeenCalledWith({ type: 'window', includeUncontrolled: true });
    expect(clients.openWindow).not.toHaveBeenCalled();
  });

  it('opens a new window when an uncontrolled window refuses to navigate', async () => {
    const client = windowClient();
    client.navigate = vi.fn(() => Promise.reject(new TypeError('not controlled')));
    const clients = clientsWith([client]);

    await openUrl(clients, '/home', 10);

    expect(clients.openWindow).toHaveBeenCalledWith('/home');
  });

  it('opens a new window when no window is open', async () => {
    const clients = clientsWith([]);

    await openUrl(clients, '/messages/1');

    expect(clients.openWindow).toHaveBeenCalledWith('/messages/1');
  });

  it('asks the web app to route there instead of reloading it', async () => {
    const client = windowClient({ reply: { ok: true } });

    await openUrl(clientsWith([client]), '/messages/1');

    expect(client.focus).toHaveBeenCalled();
    expect(client.postMessage).toHaveBeenCalledWith({ type: NAVIGATE_REQUEST, path: '/messages/1' }, expect.any(Array));
    expect(client.navigate).not.toHaveBeenCalled();
  });

  it('falls back to a full navigation when the page does not answer', async () => {
    const client = windowClient();

    await openUrl(clientsWith([client]), '/home', 10);

    expect(client.navigate).toHaveBeenCalledWith('/home');
  });

  it('falls back to a full navigation when the page declines', async () => {
    const client = windowClient({ reply: { ok: false } });

    await openUrl(clientsWith([client]), '/home', 10);

    expect(client.navigate).toHaveBeenCalledWith('/home');
  });

  it('prefers the focused window', async () => {
    const background = windowClient({ reply: { ok: true }, focused: false });
    const front = windowClient({ reply: { ok: true } });

    await openUrl(clientsWith([background, front]), '/home');

    expect(front.postMessage).toHaveBeenCalled();
    expect(background.postMessage).not.toHaveBeenCalled();
  });

  it('tells the web app which account the notification is for', async () => {
    const client = windowClient({ reply: { ok: true } });

    await openUrl(clientsWith([client]), '/@bob/5', 10, '7');

    expect(client.postMessage).toHaveBeenCalledWith(
      { type: NAVIGATE_REQUEST, path: '/@bob/5', accountId: '7' },
      expect.any(Array),
    );
  });

  it('tags the address with the account when it has to navigate or open a window itself', async () => {
    const stale = windowClient();
    await openUrl(clientsWith([stale]), '/@bob/5?a=1#x', 10, '7');
    expect(stale.navigate).toHaveBeenCalledWith('/@bob/5?a=1&ma_for=7#x');

    const none = clientsWith([]);
    await openUrl(none, '/messages/1', 10, '7');
    expect(none.openWindow).toHaveBeenCalledWith('/messages/1?ma_for=7');
  });

  it('keeps plain addresses when the account is unknown', () => {
    expect(withPushTarget('/home', null)).toBe('/home');
    expect(withPushTarget('/home', '12')).toBe('/home?ma_for=12');
  });

  it('opens a window when the client cannot navigate', async () => {
    const clients = clientsWith([windowClient({ navigate: false })]);

    await openUrl(clients, '/home', 10);

    expect(clients.openWindow).toHaveBeenCalledWith('/home');
  });
});
