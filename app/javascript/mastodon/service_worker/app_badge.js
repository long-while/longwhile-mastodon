export const BADGE_CACHE = 'mastodon-app-badge';
export const BADGE_KEY = '/__app_badge_count';

export const readBadgeCount = async (cacheStorage) => {
  try {
    const cache = await cacheStorage.open(BADGE_CACHE);
    const response = await cache.match(BADGE_KEY);
    if (!response) return 0;

    const count = Number.parseInt(await response.text(), 10);
    return Number.isFinite(count) && count > 0 ? count : 0;
  } catch {
    return 0;
  }
};

export const writeBadgeCount = async (cacheStorage, count) => {
  try {
    const cache = await cacheStorage.open(BADGE_CACHE);
    await cache.put(BADGE_KEY, new Response(String(count)));
  } catch {
  }
};

export const applyBadge = async (target, count) => {
  try {
    if (count > 0 && typeof target.setAppBadge === 'function') {
      await target.setAppBadge(count);
    } else if (count <= 0 && typeof target.clearAppBadge === 'function') {
      await target.clearAppBadge();
    }
  } catch {
  }
};

export const bumpBadge = async (cacheStorage, target) => {
  const next = (await readBadgeCount(cacheStorage)) + 1;

  await writeBadgeCount(cacheStorage, next);
  await applyBadge(target, next);
};
