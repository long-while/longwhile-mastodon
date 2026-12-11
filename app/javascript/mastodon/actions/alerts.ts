import { defineMessages } from 'react-intl';
import type { MessageDescriptor } from 'react-intl';

import { createAction } from '@reduxjs/toolkit';

import { AxiosError } from 'axios';
import type { AxiosResponse } from 'axios';

import type { Alert } from 'mastodon/models/alert';
import { isServerUnavailable } from 'mastodon/utils/server_availability';

interface ApiErrorResponse {
  error?: string;
}

const GATEWAY_STATUSES = new Set([502, 503, 504]);

const messages = defineMessages({
  unexpectedTitle: {
    id: 'alert.unexpected.title',
    defaultMessage: 'Something went wrong',
  },
  unexpectedMessage: {
    id: 'alert.unexpected.message',
    defaultMessage:
      'The request could not be processed. Please refresh and try again.',
  },
  offlineTitle: { id: 'alert.offline.title', defaultMessage: 'Offline' },
  offlineMessage: {
    id: 'alert.offline.message',
    defaultMessage:
      'You are not connected to the internet. Please try again once you are back online.',
  },
  serverErrorMessage: {
    id: 'alert.server_error.message',
    defaultMessage: "The server isn't responding. Please try again shortly.",
  },
  serverFailedMessage: {
    id: 'alert.server_failed.message',
    defaultMessage:
      'The server could not process the request. Please try again shortly.',
  },
  rateLimitedTitle: {
    id: 'alert.rate_limited.title',
    defaultMessage: 'Too many requests',
  },
  rateLimitedMessage: {
    id: 'alert.rate_limited.message',
    defaultMessage: 'Please retry after {retry_time, time, medium}.',
  },
  rateLimitedMessageNoTime: {
    id: 'alert.rate_limited.message_no_time',
    defaultMessage: 'Too many requests. Please try again shortly.',
  },
  badRequest: {
    id: 'alert.bad_request.message',
    defaultMessage: 'The request could not be processed. Please try again.',
  },
  unauthorized: {
    id: 'alert.unauthorized.message',
    defaultMessage:
      'You have been signed out. Please refresh and sign in again.',
  },
  forbidden: {
    id: 'alert.forbidden.message',
    defaultMessage:
      "You can't do this. You may not have permission, or the other person may have blocked it.",
  },
  notFound: {
    id: 'alert.not_found.message',
    defaultMessage: 'Not found. It may have already been deleted.',
  },
  conflict: {
    id: 'alert.conflict.message',
    defaultMessage:
      'The content changed in the meantime. Please refresh and try again.',
  },
  tooLarge: {
    id: 'alert.too_large.message',
    defaultMessage:
      'The file is too large. Please reduce its size and upload it again.',
  },
  sessionExpired: {
    id: 'alert.session_expired.message',
    defaultMessage:
      'This page was open too long and could not save. Please refresh and try again.',
  },
  unprocessable: {
    id: 'alert.unprocessable.message',
    defaultMessage:
      'The content you entered could not be processed. Please check it and try again.',
  },
  unsupportedMedia: {
    id: 'alert.unsupported_media.message',
    defaultMessage:
      'This file type is not supported. Please upload a photo (JPG, PNG, GIF, WebP, HEIC) or a video (MP4, etc.).',
  },
  mediaProcessing: {
    id: 'alert.media_processing.message',
    defaultMessage:
      'The file could not be processed. Please save it in another format and upload it again.',
  },
});

const HANGUL = /[가-힣]/;
const VALIDATION_PREFIX = /^[^:]*검증에 실패[^:]*:\s*/;

const serverTextIn = (data: unknown): string | undefined => {
  if (typeof data !== 'object' || data === null) return undefined;
  const { error } = data as ApiErrorResponse;
  return typeof error === 'string' ? error : undefined;
};

const koreanServerText = (text: string | undefined): string | undefined => {
  if (!text || !HANGUL.test(text)) return undefined;
  const stripped = text.replace(VALIDATION_PREFIX, '').trim();
  return stripped || undefined;
};

const clientErrorMessage = (
  status: number,
  serverText: string | undefined,
): MessageDescriptor | string => {
  const korean = koreanServerText(serverText);
  if (korean) return korean;

  const text = serverText ?? '';

  switch (status) {
    case 401:
      return messages.unauthorized;
    case 403:
      return messages.forbidden;
    case 404:
    case 410:
      return messages.notFound;
    case 409:
      return messages.conflict;
    case 413:
      return messages.tooLarge;
    case 422:
      if (/CSRF|authenticity/i.test(text)) return messages.sessionExpired;
      if (/File type of uploaded media/i.test(text))
        return messages.unsupportedMedia;
      if (/Error processing thumbnail/i.test(text))
        return messages.mediaProcessing;
      return messages.unprocessable;
    default:
      return messages.badRequest;
  }
};

export const dismissAlert = createAction<{ key: number }>('alerts/dismiss');

export const clearAlerts = createAction('alerts/clear');

export const showAlert = createAction<Omit<Alert, 'key'>>('alerts/show');

const ignoreAlert = createAction('alerts/ignore');

export const showAlertForError = (error: unknown, skipNotFound = false) => {
  if (error instanceof AxiosError && error.response) {
    const { status, headers } = error.response;
    const { data } = error.response as AxiosResponse<
      ApiErrorResponse | string | undefined
    >;

    // Skip these errors as they are reflected in the UI
    if (skipNotFound && (status === 404 || status === 410)) {
      return ignoreAlert();
    }

    if (GATEWAY_STATUSES.has(status) && isServerUnavailable()) {
      return ignoreAlert();
    }

    const serverText = serverTextIn(data);

    if (status >= 500) {
      const korean = koreanServerText(serverText);
      if (korean) return showAlert({ message: korean });

      return showAlert({
        message:
          status === 500
            ? messages.serverFailedMessage
            : messages.serverErrorMessage,
      });
    }

    // Rate limit errors
    if (status === 429) {
      const reset = headers['x-ratelimit-reset'] as string | undefined;

      if (reset) {
        return showAlert({
          title: messages.rateLimitedTitle,
          message: messages.rateLimitedMessage,
          values: { retry_time: new Date(reset) },
        });
      }

      return showAlert({
        title: messages.rateLimitedTitle,
        message: messages.rateLimitedMessageNoTime,
      });
    }

    return showAlert({ message: clientErrorMessage(status, serverText) });
  }

  // An aborted request, e.g. due to reloading the browser window, is not really an error
  if (error instanceof AxiosError && error.code === AxiosError.ECONNABORTED) {
    return ignoreAlert();
  }

  if (error instanceof AxiosError && error.code === AxiosError.ERR_NETWORK) {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return showAlert({
        title: messages.offlineTitle,
        message: messages.offlineMessage,
      });
    }

    if (isServerUnavailable()) return ignoreAlert();

    return showAlert({ message: messages.serverErrorMessage });
  }

  console.error(error);

  return showAlert({
    title: messages.unexpectedTitle,
    message: messages.unexpectedMessage,
  });
};
