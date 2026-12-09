import { describe, expect, it, vi } from 'vitest';

import { applyBadge, BADGE_KEY, bumpBadge, readBadgeCount } from '../app_badge';

const createCaches = (initial) => {
  const store = new Map(initial ? [[BADGE_KEY, initial]] : []);
  const cache = {
    match: (key) => Promise.resolve(store.has(key) ? new Response(store.get(key)) : undefined),
    put: async (key, response) => {
      store.set(key, await response.text());
    },
  };

  return { store, storage: { open: vi.fn(() => Promise.resolve(cache)) } };
};

describe('app badge', () => {
  it('bumps the stored count and shows it', async () => {
    const { store, storage } = createCaches('4');
    const target = { setAppBadge: vi.fn(() => Promise.resolve()) };

    await bumpBadge(storage, target);

    expect(store.get(BADGE_KEY)).toBe('5');
    expect(target.setAppBadge).toHaveBeenCalledWith(5);
  });

  it('reads garbage or a broken cache as zero', async () => {
    expect(await readBadgeCount(createCaches('abc').storage)).toBe(0);
    expect(await readBadgeCount({ open: () => Promise.reject(new Error('no')) })).toBe(0);
  });

  it('clears the badge at zero and ignores platforms without badges', async () => {
    const target = { clearAppBadge: vi.fn(() => Promise.resolve()) };

    await applyBadge(target, 0);
    await applyBadge({}, 3);

    expect(target.clearAppBadge).toHaveBeenCalled();
  });

  it('swallows a rejected badge call', async () => {
    const target = { setAppBadge: vi.fn(() => Promise.reject(new Error('denied'))) };

    await expect(applyBadge(target, 2)).resolves.toBeUndefined();
  });
});
