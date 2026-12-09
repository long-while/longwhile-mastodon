// @ts-check

import { dmChatEnabled, me } from '../initial_state';
import { getLocale } from '../locales';
import { connectStream } from '../stream';

import {
  fetchAnnouncements,
  updateAnnouncements,
  updateReaction as updateAnnouncementsReaction,
  deleteAnnouncement,
} from './announcements';
import { catchUpWithServer, installResumeCatchUp } from './catch_up';
import { updateConversations } from './conversations';
import { createFallbackPoller } from '../features/messages/util/fallback_poller';

import { dmChatStreamUpdate, dmMessageReceived, pollDmChat, setDmStreamConnected, updateDmReadState } from './dm_rooms';
import { processNewNotificationForGroups, refreshStaleNotificationGroups, pollRecentNotifications as pollRecentGroupNotifications } from './notification_groups';
import { updateNotifications } from './notifications';
import { updateStatus } from './statuses';
import {
  updateTimeline,
  deleteFromTimelines,
  expandHomeTimeline,
  connectTimeline,
  disconnectTimeline,
  fillHomeTimelineGaps,
  fillPublicTimelineGaps,
  fillCommunityTimelineGaps,
  fillListTimelineGaps,
} from './timelines';

/**
 * @param {number} max
 * @returns {number}
 */
const randomUpTo = max =>
  Math.floor(Math.random() * Math.floor(max));

/**
 * @param {string} timelineId
 * @param {string} channelName
 * @param {Object.<string, string>} params
 * @param {Object} options
 * @param {function(Function, Function): Promise<void>} [options.fallback]
 * @param {function(): void} [options.fillGaps]
 * @param {function(): void} [options.onReconnect]
 * @param {function(import('../api_types/statuses').ApiStatusJSON): boolean} [options.accept]
 * @param {boolean} [options.updatesOnly]
 * @returns {function(): void}
 */
export const connectTimelineStream = (timelineId, channelName, params = {}, options = {}) => {
  const { messages } = getLocale();

  return connectStream(channelName, params, (dispatch, getState) => {
    const locale = getState().getIn(['meta', 'locale']);

    // @ts-expect-error
    let pollingId;
    let connectedBefore = false;

    /**
     * @param {function(Function, Function): Promise<void>} fallback
     */

    const useFallback = async fallback => {
      // @ts-ignore
      const scheduledId = pollingId;

      await fallback(dispatch, getState);

      // @ts-ignore
      if (pollingId !== scheduledId) return;

      // eslint-disable-next-line react-hooks/rules-of-hooks -- this is not a react hook
      pollingId = setTimeout(() => useFallback(fallback), 20000 + randomUpTo(20000));
    };

    return {
      onConnect() {
        dispatch(connectTimeline(timelineId));

        // @ts-expect-error
        if (pollingId) {
          // @ts-ignore
          clearTimeout(pollingId); pollingId = null;
        }

        if (options.fillGaps) {
          dispatch(options.fillGaps());
        }

        if (connectedBefore && options.onReconnect) {
          options.onReconnect();
        }
        connectedBefore = true;
      },

      onDisconnect() {
        dispatch(disconnectTimeline({ timeline: timelineId }));

        if (options.fallback) {
          // @ts-expect-error
          pollingId = setTimeout(() => useFallback(options.fallback), randomUpTo(40000));
        }
      },

      onReceive(data) {
        if (options.updatesOnly && data.event !== 'update') {
          return;
        }

        switch (data.event) {
        case 'update':
          // @ts-expect-error
          dispatch(updateTimeline(timelineId, JSON.parse(data.payload), options.accept));
          break;
        case 'status.update':
          // @ts-expect-error
          dispatch(updateStatus(JSON.parse(data.payload)));
          break;
        case 'delete':
          dispatch(deleteFromTimelines(data.payload));
          break;
        case 'notification': {
          // @ts-expect-error
          const notificationJSON = JSON.parse(data.payload);

          if (dmChatEnabled && notificationJSON.type === 'mention' && notificationJSON.status?.visibility === 'direct') {
            break;
          }

          dispatch(updateNotifications(notificationJSON, messages, locale));
          // TODO: remove this once the groups feature replaces the previous one
          dispatch(processNewNotificationForGroups(notificationJSON));
          break;
        }
        case 'notifications_merged': {
          dispatch(refreshStaleNotificationGroups());
          break;
        }
        case 'conversation': {
          // @ts-expect-error
          const conversation = JSON.parse(data.payload);

          dispatch(updateConversations(conversation));

          if (dmChatEnabled) {
            dispatch(dmChatStreamUpdate());

            const dmSound = getState().getIn(['settings', 'notifications', 'sounds', 'mention'], true);
            if (dmSound && conversation?.last_status?.account?.id !== me) {
              dispatch(dmMessageReceived());
            }
          }

          break;
        }
        case 'announcement':
          // @ts-expect-error
          dispatch(updateAnnouncements(JSON.parse(data.payload)));
          break;
        case 'announcement.reaction':
          // @ts-expect-error
          dispatch(updateAnnouncementsReaction(JSON.parse(data.payload)));
          break;
        case 'announcement.delete':
          dispatch(deleteAnnouncement(data.payload));
          break;
        }
      },
    };
  });
};

/**
 * @param {Function} dispatch
 */
async function refreshHomeTimelineAndNotification(dispatch) {
  await dispatch(expandHomeTimeline({ maxId: undefined }));

  if (dmChatEnabled && !isDmFallbackPolling()) {
    await dispatch(pollDmChat());
  }

  // TODO: polling for merged notifications
  try {
    await dispatch(pollRecentGroupNotifications());
  } catch {
    // TODO
  }

  await dispatch(fetchAnnouncements());
}

/**
 * @type {Set<Function>}
 */
const managedConnections = new Set();

/**
 * @returns {(dispatch: Function, getState: Function) => () => void}
 */
export const connectUserStream = () => (dispatch, getState) => {
  const catchUpOptions = { skipDmRooms: isDmFallbackPolling };
  const disconnectStream = dispatch(
    connectTimelineStream('home', 'user', {}, {
      fallback: refreshHomeTimelineAndNotification,
      fillGaps: fillHomeTimelineGaps,
      onReconnect: () => dispatch(catchUpWithServer({ ...catchUpOptions, force: true })),
    }),
  );
  const removeResume = installResumeCatchUp(/** @type {import('../store').AppDispatch} */ (dispatch), catchUpOptions);

  const disconnect = () => {
    removeResume();
    if (typeof disconnectStream === 'function') disconnectStream();
  };

  managedConnections.add(disconnect);

  return () => {
    managedConnections.delete(disconnect);
    disconnect();
  };
};

/**
 * @param {import('../api_types/statuses').ApiStatusJSON} status
 * @param {Object} options
 * @param {boolean} [options.onlyMedia]
 * @returns {boolean}
 */
const acceptsIntoPublicTootTimeline = (status, { onlyMedia }) => {
  if (status.mentions?.length) return false;
  if (status.reblog?.mentions?.length) return false;

  if (status.in_reply_to_id && status.in_reply_to_account_id !== status.account?.id) return false;

  if (onlyMedia && !status.media_attachments?.length) return false;

  return true;
};

/**
 * @param {string} timelineId
 * @param {Object} options
 * @param {boolean} [options.onlyMedia]
 * @param {function(): object} options.fillGaps
 * @returns {function(): void}
 */
const connectPublicTootStream = (timelineId, { onlyMedia, fillGaps }) =>
  connectTimelineStream(timelineId, 'user', {}, {
    fillGaps,
    updatesOnly: true,
    accept: status => acceptsIntoPublicTootTimeline(status, { onlyMedia }),
  });

/**
 * @param {Object} options
 * @param {boolean} [options.onlyMedia]
 * @returns {function(): void}
 */
export const connectCommunityStream = ({ onlyMedia } = {}) =>
  connectPublicTootStream(`community${onlyMedia ? ':media' : ''}`, {
    onlyMedia,
    fillGaps: () => fillCommunityTimelineGaps({ onlyMedia }),
  });

/**
 * @param {Object} options
 * @param {boolean} [options.onlyMedia]
 * @param {boolean} [options.onlyRemote]
 * @returns {function(): void}
 */
export const connectPublicStream = ({ onlyMedia, onlyRemote } = {}) => {
  const timelineId = `public${onlyRemote ? ':remote' : ''}${onlyMedia ? ':media' : ''}`;

  if (onlyRemote) {
    return connectTimelineStream(timelineId, timelineId, {}, { fillGaps: () => fillPublicTimelineGaps({ onlyMedia, onlyRemote }) });
  }

  return connectPublicTootStream(timelineId, {
    onlyMedia,
    fillGaps: () => fillPublicTimelineGaps({ onlyMedia }),
  });
};

/**
 * @param {string} columnId
 * @param {string} tagName
 * @param {boolean} onlyLocal
 * @param {function(object): boolean} accept
 * @returns {function(): void}
 */
export const connectHashtagStream = (columnId, tagName, onlyLocal, accept) =>
  connectTimelineStream(`hashtag:${columnId}${onlyLocal ? ':local' : ''}`, `hashtag${onlyLocal ? ':local' : ''}`, { tag: tagName }, { accept });

/**
 * @returns {function(): void}
 */
export const connectDirectStream = () =>
  connectTimelineStream('direct', 'direct');

/** @type {Set<object>} */
const runningDmPollers = new Set();

/**
 * @returns {boolean}
 */
export const isDmFallbackPolling = () => runningDmPollers.size > 0;

/**
 * @param {Function} dispatch
 * @param {import('../features/messages/util/fallback_poller').FallbackPoller} poller
 * @returns {{ onConnect: (function(): void), onReceive: (function(import('../stream').StreamEvent): void), onDisconnect: (function(): void) }}
 */
const createDmChatHandlers = (dispatch, poller) => ({
  onConnect() {
    poller.stop();
    dispatch(setDmStreamConnected({ connected: true }));

    dispatch(dmChatStreamUpdate());
  },

  onDisconnect() {
    dispatch(setDmStreamConnected({ connected: false }));

    poller.start();
  },

  onReceive(data) {
    switch (data.event) {
    case 'update':
      dispatch(dmChatStreamUpdate());
      break;
    case 'status.update':
      // @ts-expect-error
      dispatch(updateStatus(JSON.parse(data.payload)));
      break;
    case 'delete':
      dispatch(deleteFromTimelines(data.payload));
      break;
    case 'conversation':
      // @ts-expect-error
      dispatch(updateConversations(JSON.parse(data.payload)));

      dispatch(dmChatStreamUpdate());
      break;
    case 'dm.read': {
      // @ts-expect-error
      const read = JSON.parse(data.payload);

      dispatch(updateDmReadState({
        roomId: read.dm_room_id,
        accountId: read.account_id,
        lastReadStatusId: read.last_read_status_id,
      }));
      break;
    }
    }
  },
});

/**
 * @returns {function(Function): function(): void}
 */
export const connectDmChatStream = () => (dispatch) => {
  const pollerKey = {};
  const poller = createFallbackPoller({
    poll: async () => {
      const result = await dispatch(pollDmChat());
      return result.payload ?? 'error';
    },
    onStateChange: running => {
      if (running) {
        runningDmPollers.add(pollerKey);
      } else {
        runningDmPollers.delete(pollerKey);
      }
    },
  });

  let disconnect;

  try {
    disconnect = dispatch(connectStream('direct', {}, () => createDmChatHandlers(dispatch, poller)));
  } catch (error) {
    poller.dispose();
    throw error;
  }

  return () => {
    poller.dispose();
    disconnect();
  };
};

/**
 * @param {string} listId
 * @returns {function(): void}
 */
export const connectListStream = listId =>
  connectTimelineStream(`list:${listId}`, 'list', { list: listId }, { fillGaps: () => fillListTimelineGaps(listId) });

/**
 * @returns {void}
 */
/**
 * @returns {(dispatch: Function) => void}
 */
export const streamingDisconnectAll = () => () => {
  Array.from(managedConnections).forEach((disconnect) => {
    try {
      disconnect();
    } catch (error) {
      console.error('Failed to disconnect stream:', error);
    }
    managedConnections.delete(disconnect);
  });
};

/**
 * @returns {function(): void}
 */
/**
 * @returns {(dispatch: Function, getState: Function) => () => void}
 */
export const streamingConnectAll = () => (dispatch, getState) => {
  dispatch(streamingDisconnectAll());
  return dispatch(connectUserStream());
};
