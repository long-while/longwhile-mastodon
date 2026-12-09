export const NAVIGATE_REQUEST = 'ma:navigate';
export const NAVIGATE_TIMEOUT_MS = 500;

const findBestClient = (clients) => {
  const focusedClient = clients.find((client) => client.focused);
  const visibleClient = clients.find((client) => client.visibilityState === 'visible');

  return focusedClient || visibleClient || clients[0];
};

export const askToNavigate = (client, path, timeoutMs = NAVIGATE_TIMEOUT_MS) =>
  new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), timeoutMs);

    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve(event.data?.ok === true);
    };

    try {
      client.postMessage({ type: NAVIGATE_REQUEST, path }, [channel.port2]);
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
 */
export const openUrl = async (clients, url, timeoutMs = NAVIGATE_TIMEOUT_MS) => {
  const clientList = await clients.matchAll({ type: 'window', includeUncontrolled: true });

  if (clientList.length === 0) return clients.openWindow(url);

  const client = await focusClient(findBestClient(clientList));

  if (await askToNavigate(client, url, timeoutMs)) return client;

  if ('navigate' in client) {
    try {
      return await navigateClient(client, url);
    } catch {
    }
  }

  return clients.openWindow(url);
};
