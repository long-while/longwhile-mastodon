import { useEffect, useRef, useState } from 'react';

import { MULTI_ACCOUNT_REQUEST_TIMEOUT } from 'mastodon/api/multi_accounts_constants';
import { decryptToken } from 'mastodon/utils/multi_account_crypto';
import { loadEncryptedToken } from 'mastodon/utils/multi_account_db';

export const UNREAD_CACHE_TTL = 60_000;

const UNREAD_COUNT_PATH = '/api/v2/notifications/unread_count';

const GROUPED_TYPES = ['favourite', 'reblog', 'follow'];

interface CacheEntry {
  count: number | null;
  at: number;
}

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<number | null>>();

export const resetUnreadCountCache = () => {
  cache.clear();
  inflight.clear();
};

export const dropUnreadCount = (accountId: string) => {
  cache.delete(accountId);
  inflight.delete(accountId);
};

const unreadCountUrl = (): string => {
  const params = new URLSearchParams();
  GROUPED_TYPES.forEach((type) => {
    params.append('grouped_types[]', type);
  });

  return `${UNREAD_COUNT_PATH}?${params.toString()}`;
};

const parseCount = (payload: unknown): number | null => {
  const count = (payload as { count?: unknown } | null)?.count;

  return typeof count === 'number' && Number.isFinite(count) && count >= 0
    ? Math.floor(count)
    : null;
};

const requestUnreadCount = async (
  accountId: string,
): Promise<number | null> => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => {
    controller.abort();
  }, MULTI_ACCOUNT_REQUEST_TIMEOUT);

  try {
    const payload = await loadEncryptedToken(accountId);

    if (!payload) {
      return null;
    }

    const token = await decryptToken(payload);

    const response = await fetch(unreadCountUrl(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal,
    });

    if (!response.ok) {
      return null;
    }

    return parseCount(await response.json());
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
};

export const fetchUnreadCount = (
  accountId: string,
  now: number = Date.now(),
): Promise<number | null> => {
  const cached = cache.get(accountId);

  if (cached && now - cached.at < UNREAD_CACHE_TTL) {
    return Promise.resolve(cached.count);
  }

  const pending = inflight.get(accountId);

  if (pending) {
    return pending;
  }

  const request = requestUnreadCount(accountId).then((count) => {
    if (inflight.get(accountId) === request) {
      inflight.delete(accountId);
      cache.set(accountId, { count, at: Date.now() });
    }

    return count;
  });

  inflight.set(accountId, request);

  return request;
};

export type UnreadCounts = Readonly<Record<string, number>>;

const EMPTY: UnreadCounts = {};

export const useUnreadCounts = (
  accountIds: readonly string[],
  active: boolean,
): UnreadCounts => {
  const [counts, setCounts] = useState<UnreadCounts>(EMPTY);
  const idsKey = accountIds.join(',');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!active || idsKey === '') {
      return;
    }

    const ids = idsKey.split(',');

    ids.forEach((accountId) => {
      void fetchUnreadCount(accountId).then((count) => {
        if (!mountedRef.current) {
          return;
        }

        const next = count ?? 0;

        setCounts((previous) =>
          (previous[accountId] ?? 0) === next
            ? previous
            : { ...previous, [accountId]: next },
        );
      });
    });
  }, [active, idsKey]);

  return counts;
};

export const formatUnreadCount = (count: number, max = 99): string =>
  count > max ? `${max}+` : String(count);
