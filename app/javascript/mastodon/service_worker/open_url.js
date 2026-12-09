export const NAVIGATE_REQUEST = 'ma:navigate';
export const NAVIGATE_TIMEOUT_MS = 500;

const findBestClient = (clients) => {
  const focusedClient = clients.find((client) => client.focused);
  const visibleClient = clients.find((client) => client.visibilityState === 'visible');

  return focusedClient || visibleClient || clients[0];
};

export const PUSH_TARGET_PARAM = 'ma_for';

export const withPushTarget = (url, accountId) => {
  if (!accountId) return url;

  const separator = url.includes('?') ? '&' : '?';
  const hashAt = url.indexOf('#');
  const [base, hash] = hashAt === -1 ? [url, ''] : [url.slice(0, hashAt), url.slice(hashAt)];

  return `${base}${separator}${PUSH_TARGET_PARAM}=${encodeURIComponent(accountId)}${hash}`;
};

export const askToNavigate = (client, path, timeoutMs = NAVIGATE_TIMEOUT_MS, accountId = null) =>
  new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), timeoutMs);

    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve(event.data?.ok === true);
    };

    try {
      const message = accountId ? { type: NAVIGATE_REQUEST, path, accountId } : { type: NAVIGATE_REQUEST, path };

      client.postMessage(message, [channel.port2]);
    } catch {
      clearTimeout(timer);
      resolve(false);
    }
  });

const focusClient = async (client) => {
  try {
    return (await client.focus()) ?? client;
  } catch {
    return client;
  }
};

const navigateClient = async (client, url) => {
  const navigated = await client.navigate(url);
  return navigated ? focusClient(navigated) : undefined;
};

/**
 * @param {{ matchAll: Function, openWindow: Function }} clients
 * @param {string} url
 * @param {number} [timeoutMs]
 * @param {string|null} [accountId]
 */
export const openUrl = async (clients, url, timeoutMs = NAVIGATE_TIMEOUT_MS, accountId = null) => {
  const targetUrl = withPushTarget(url, accountId);

  const clientList = await clients.matchAll({ type: 'window', includeUncontrolled: true });

  if (clientList.length === 0) return clients.openWindow(targetUrl);

  const client = await focusClient(findBestClient(clientList));

  if (await askToNavigate(client, url, timeoutMs, accountId)) return client;

  if ('navigate' in client) {
    try {
      return await navigateClient(client, targetUrl);
    } catch {
    }
  }

  return clients.openWindow(targetUrl);
};
