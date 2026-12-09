import { IntlMessageFormat } from 'intl-messageformat';

// see config/vite/plugins/sw-locales
// it needs to be updated when new locale keys are used in this file
import locales from "virtual:mastodon-sw-locales";

import { stripLeadingMentions } from '../features/messages/util/strip_leading_mentions';

import { bumpBadge } from './app_badge';
import { htmlToPlainText } from './html_to_plain_text';
import { openUrl } from './open_url';
import {
  collectPresence,
  MAX_CONSECUTIVE,
  shouldSuppressPush,
} from './push_suppression';

export { htmlToPlainText };

const MAX_NOTIFICATIONS = 5;
const GROUP_TAG = 'tag';
const FALLBACK_LOCALES = ['ko', 'en'];
const DEFAULT_ICON = '/app-icons/192.png';
const BADGE = '/badge.png';

const lookupMessage = (messageId, locale) => {
  for (const candidate of [locale, ...FALLBACK_LOCALES]) {
    const message = locales[candidate]?.[messageId];
    if (message) return { message, locale: candidate };
  }

  return null;
};

export const formatMessage = (messageId, locale, values = {}) => {
  const found = lookupMessage(messageId, locale);
  if (!found) return null;

  try {
    return new IntlMessageFormat(found.message, found.locale).format(values);
  } catch {
    return null;
  }
};

const sortNewestFirst = (n1, n2) => (n2.timestamp ?? 0) - (n1.timestamp ?? 0);

const groupTitle = (locale, count) =>
  formatMessage('notifications.group', locale, { count }) ?? `${count}개의 알림`;

const sharedAccountId = (accountIds, incoming) =>
  incoming && accountIds.every(id => id === incoming) ? incoming : undefined;

const collapseIntoGroup =(notifications, options) => {
  const count = notifications.length + 1;
  const group = {
    title: groupTitle(options.data.preferred_locale, count),
    body: [...notifications].sort(sortNewestFirst).map(notification => notification.title).join('\n'),
    badge: BADGE,
    icon: DEFAULT_ICON,
    tag: GROUP_TAG,
    data: {
      url: '/notifications',
      count,
      preferred_locale: options.data.preferred_locale,
      account_id: sharedAccountId(notifications.map(n => n.data?.account_id), options.data.account_id),
    },
  };

  notifications.forEach(notification => notification.close());

  return self.registration.showNotification(group.title, group);
};

const appendToGroup = (existing, options) => {
  const group = cloneNotification(existing);
  const count = group.data.count + 1;

  group.title = groupTitle(options.data.preferred_locale, count);
  group.body  = `${options.title}\n${group.body}`;
  group.data  = {
    ...group.data,
    count,
    account_id: sharedAccountId([group.data.account_id], options.data.account_id),
  };

  return self.registration.showNotification(group.title, group);
};

const notify = options =>
  self.registration.getNotifications().then(notifications => {
    if (options.tag && notifications.some(notification => notification.tag === options.tag)) {
      return self.registration.showNotification(options.title, options);
    }

    if (notifications.length >= MAX_NOTIFICATIONS) {
      return collapseIntoGroup(notifications, options);
    }

    if (notifications.length === 1 && notifications[0].tag === GROUP_TAG) {
      return appendToGroup(notifications[0], options);
    }

    return self.registration.showNotification(options.title, options);
  });

const fetchFromApi = (path, method, accessToken) => {
  const url = (new URL(path, self.location)).href;

  return fetch(url, {
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },

    method: method,
    credentials: 'include',
  }).then(res => {
    if (res.ok) {
      return res;
    } else {
      throw new Error(res.status);
    }
  }).then(res => res.json());
};

const cloneNotification = notification => {
  const clone = {};
  let k;

  // Object.assign() does not work with notifications
  for(k in notification) {
    clone[k] = notification[k];
  }

  return clone;
};

const displayName = account => {
  if (!account) return '';
  return account.display_name?.length > 0 ? account.display_name : account.username;
};

const isDirect = notification => notification.status?.visibility === 'direct';

const TITLE_KEYS = {
  mention: n => (isDirect(n) ? 'notification.direct_message' : 'notification.mention'),
  favourite: n => (isDirect(n) ? 'notification.favourite_pm' : 'notification.favourite'),
  follow: 'notification.follow',
  follow_request: 'notification.follow_request',
  reblog: 'notification.reblog',
  poll: 'notification.poll',
  status: 'notification.status',
  update: 'notification.update',
  quote: 'notification.quote',
  quoted_update: 'notification.quoted_update',
  moderation_warning: 'notification.moderation_warning',
  severed_relationships: 'notification.relationships_severance_event',
  annual_report: 'notification.annual_report.message',
  announcement: 'notification.announcement',
  'admin.sign_up': 'notification.admin.sign_up',
  'admin.report': 'notification.admin.report',
};

const titleValues = notification => ({
  name: notification.type === 'severed_relationships'
    ? notification.event?.target_name ?? ''
    : displayName(notification.account),
  target: notification.report?.target_account?.acct ?? '',
  year: notification.annual_report?.year ?? '',
});

export const titleFor = (notification, locale) => {
  const key = TITLE_KEYS[notification.type];
  if (!key) return null;

  const messageId = typeof key === 'function' ? key(notification) : key;
  return formatMessage(messageId, locale, titleValues(notification));
};

const ACCOUNT_ONLY = new Set(['follow', 'follow_request', 'admin.sign_up']);

const bodyFor = (notification, push) => {
  if (notification.type === 'announcement') {
    return htmlToPlainText(notification.status?.content ?? notification.announcement?.content);
  }

  if (!notification.status) {
    return ACCOUNT_ONLY.has(notification.type) ? undefined : push.body;
  }

  const text = htmlToPlainText(notification.status.content);
  return isDirect(notification) ? stripLeadingMentions(text) : text;
};

export const urlFor = (notification, push) => {
  if (push.dm_room_id) return `/messages/${push.dm_room_id}`;
  if (isDirect(notification)) return '/messages';
  if (notification.status) return `/@${notification.status.account.acct}/${notification.status.id}`;
  if (notification.type === 'announcement') return '/home';
  if (ACCOUNT_ONLY.has(notification.type) && notification.account) return `/@${notification.account.acct}`;

  return '/notifications';
};

const dmTag = (type, push) => (type === 'mention' && push.dm_room_id ? `dm-${push.dm_room_id}` : null);

const statusImage = status => status?.media_attachments?.[0]?.preview_url || undefined;

const applyStatusActions = (options, notification, locale) => {
  const { status } = notification;

  if (status && (status.spoiler_text || status.sensitive)) {
    options.data.hiddenBody  = options.body;
    options.data.hiddenImage = statusImage(status);

    if (status.spoiler_text) {
      options.body = status.spoiler_text;
    }

    options.image   = undefined;
    options.actions = [actionExpand(locale)];
  } else if (options.data.interactive) {
    options.actions = [actionReblog(locale), actionFavourite(locale)];
  }
};

export const buildOptions = (notification, push) => {
  const { access_token, preferred_locale } = push;
  const tag = dmTag(notification.type, push);
  const options = {
    title: titleFor(notification, preferred_locale) ?? push.title,
    body: bodyFor(notification, push),
    icon: notification.type === 'announcement' ? DEFAULT_ICON : notification.account?.avatar_static,
    timestamp: notification.created_at && new Date(notification.created_at),
    tag: tag ?? notification.id,
    renotify: tag ? true : undefined,
    badge: BADGE,
    image: statusImage(notification.status),
    data: {
      access_token,
      preferred_locale,
      account_id: push.account_id,
      id: notification.status ? notification.status.id : notification.account?.id,
      url: urlFor(notification, push),
      interactive: ['mention', 'status'].includes(notification.type) && !isDirect(notification),
    },
  };

  applyStatusActions(options, notification, preferred_locale);
  return options;
};

const fallbackUrl = push => {
  if (push.dm_room_id) return `/messages/${push.dm_room_id}`;
  if (push.notification_type === 'announcement') return '/home';

  return '/notifications';
};

export const buildFallbackOptions = (push) => {
  const tag = dmTag(push.notification_type, push);

  return {
    title: push.title,
    body: push.body,
    icon: push.notification_type === 'announcement' ? DEFAULT_ICON : push.icon,
    tag: tag ?? push.notification_id,
    renotify: tag ? true : undefined,
    timestamp: new Date(),
    badge: BADGE,
    data: {
      access_token: push.access_token,
      preferred_locale: push.preferred_locale,
      account_id: push.account_id,
      url: fallbackUrl(push),
    },
  };
};

const SUPPRESSION_CACHE = 'mastodon-push-suppression';
const SUPPRESSION_KEY = '/__push_suppressed_count';

const readSuppressedCount = async () => {
  try {
    const cache = await caches.open(SUPPRESSION_CACHE);
    const response = await cache.match(SUPPRESSION_KEY);
    if (!response) return 0;
    const count = Number.parseInt(await response.text(), 10);
    return Number.isFinite(count) ? count : 0;
  } catch {
    return MAX_CONSECUTIVE;
  }
};

const writeSuppressedCount = async (count) => {
  try {
    const cache = await caches.open(SUPPRESSION_CACHE);
    await cache.put(SUPPRESSION_KEY, new Response(String(count)));
  } catch (error) {
    console.warn('[push] could not store the suppression counter', error);
  }
};

const shouldSkipNotification = async (push) => {
  const [replies, consecutive] = await Promise.all([
    collectPresence(self.clients),
    readSuppressedCount(),
  ]);
  const suppress = shouldSuppressPush(push, replies, Date.now(), {
    consecutive,
    userAgent: self.navigator?.userAgent ?? '',
  });

  await writeSuppressedCount(suppress ? consecutive + 1 : 0);
  return suppress;
};

const UNREADABLE_PUSH_TITLE = '새 알림이 도착했습니다';

const readPush = (event) => {
  try {
    const push = event.data?.json();
    return push && typeof push === 'object' ? push : null;
  } catch (error) {
    console.warn('[push] could not read the push payload', error);
    return null;
  }
};

const showUnreadablePush = () =>
  self.registration.showNotification(UNREADABLE_PUSH_TITLE, {
    tag: 'push-unreadable',
    icon: DEFAULT_ICON,
    badge: BADGE,
    timestamp: new Date(),
    data: { url: '/notifications' },
  });

export const handlePush = (event) => {
  const push = readPush(event);

  if (!push) {
    event.waitUntil(showUnreadablePush());
    return;
  }

  event.waitUntil(
    shouldSkipNotification(push)
      .catch(() => false)
      .then((skip) => (skip ? undefined : showPushNotification(push))),
  );
};

const showPushNotification = (push) =>
  fetchFromApi(`/api/v1/notifications/${push.notification_id}`, 'get', push.access_token)
    .then(notification => notify(buildOptions(notification, push)))
    .catch(() => notify(buildFallbackOptions(push)))
    .then(() => (self.navigator ? bumpBadge(caches, self.navigator) : undefined));

const actionExpand = preferred_locale => ({
  action: 'expand',
  icon: '/web-push-icon_expand.png',
  title: formatMessage('content_warning.show_more', preferred_locale) ?? '더 보기',
});

const actionReblog = preferred_locale => ({
  action: 'reblog',
  icon: '/web-push-icon_reblog.png',
  title: formatMessage('status.reblog', preferred_locale) ?? '재게시',
});

const actionFavourite = preferred_locale => ({
  action: 'favourite',
  icon: '/web-push-icon_favourite.png',
  title: formatMessage('status.favourite', preferred_locale) ?? '마음에 들어요',
});

const expandNotification = notification => {
  const newNotification = cloneNotification(notification);
  const { data } = notification;

  newNotification.body    = data.hiddenBody;
  newNotification.image   = data.hiddenImage;
  newNotification.actions = data.interactive
    ? [actionReblog(data.preferred_locale), actionFavourite(data.preferred_locale)]
    : [];

  return self.registration.showNotification(newNotification.title, newNotification);
};

const removeActionFromNotification = (notification, action) => {
  const newNotification = cloneNotification(notification);

  newNotification.actions = newNotification.actions.filter(item => item.action !== action);

  return self.registration.showNotification(newNotification.title, newNotification);
};

const runAction = (event) => {
  const { action, notification } = event;
  const { data } = notification;

  if (action === 'expand') return expandNotification(notification);

  if (action === 'reblog' || action === 'favourite') {
    return fetchFromApi(`/api/v1/statuses/${data.id}/${action}`, 'post', data.access_token)
      .then(() => removeActionFromNotification(notification, action));
  }

  return Promise.reject(new Error(`Unknown action: ${action}`));
};

export const handleNotificationClick = (event) => {
  if (event.action) {
    event.waitUntil(runAction(event));
    return;
  }

  event.notification.close();
  const { url, account_id: accountId } = event.notification.data;

  event.waitUntil(openUrl(self.clients, url, undefined, accountId));
};
