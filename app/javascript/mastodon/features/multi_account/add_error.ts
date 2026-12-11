import { defineMessages } from 'react-intl';
import type { IntlShape, MessageDescriptor } from 'react-intl';

import {
  REDIRECT_MINT_FAILED,
  REDIRECT_STORAGE_UNAVAILABLE,
} from './redirect_flow';

export const OAUTH_POPUP_CLOSED =
  'OAuth popup was closed before authorization completed';

export const addErrorMessages = defineMessages({
  generic: {
    id: 'account_switcher.add_error',
    defaultMessage: 'Could not add the account. Please try again in a moment.',
  },
  timeout: {
    id: 'account_switcher.add_timeout',
    defaultMessage:
      'The sign-in window was open for too long and was cancelled. Please try again.',
  },
  popupOpenFailed: {
    id: 'account_switcher.add_popup_open_failed',
    defaultMessage:
      'Could not open the sign-in window. Check that popups are allowed and try again.',
  },
  closed: {
    id: 'account_switcher.oauth_popup_closed',
    defaultMessage:
      'The sign-in window was closed, so adding the account stopped.',
  },
  expired: {
    id: 'account_switcher.add_expired',
    defaultMessage:
      'Adding the account timed out or was already finished. Press "Add an account" again.',
  },
  unconfigured: {
    id: 'account_switcher.add_unconfigured',
    defaultMessage:
      'Account switching has not been set up yet. Please let the administrators know.',
  },
  network: {
    id: 'account_switcher.add_network',
    defaultMessage:
      'Could not prepare the sign-in screen. Check your internet connection and try again.',
  },
  redirectMintFailed: {
    id: 'account_switcher.redirect_mint_failed',
    defaultMessage:
      'Could not prepare to come back to this account. Please try again.',
  },
  redirectStorageUnavailable: {
    id: 'account_switcher.redirect_storage_unavailable',
    defaultMessage:
      'This browser cannot store the sign-in progress, so an account cannot be added here. If this is a private window, try again in a normal window.',
  },
});

const HANGUL = /[가-힣]/;

export const hasHangul = (value: unknown): value is string =>
  typeof value === 'string' && HANGUL.test(value);

interface ErrorShape {
  message?: unknown;
  status?: unknown;
  code?: unknown;
  response?: { status?: unknown; data?: { error?: unknown } };
}

const asShape = (error: unknown): ErrorShape =>
  typeof error === 'object' && error !== null ? (error as ErrorShape) : {};

const statusOf = (shape: ErrorShape): number | null => {
  const value = shape.response?.status ?? shape.status;
  return typeof value === 'number' ? value : null;
};

const EXACT_MESSAGES: Record<string, MessageDescriptor> = {
  [OAUTH_POPUP_CLOSED]: addErrorMessages.closed,
  [REDIRECT_MINT_FAILED]: addErrorMessages.redirectMintFailed,
  [REDIRECT_STORAGE_UNAVAILABLE]: addErrorMessages.redirectStorageUnavailable,
};

const PATTERNS: [RegExp, MessageDescriptor][] = [
  [/timed out/i, addErrorMessages.timeout],
  [/failed to (open|navigate)/i, addErrorMessages.popupOpenFailed],
  [
    /cancel|access_denied|popup was closed|cleaned up/i,
    addErrorMessages.closed,
  ],
  [/invalid state|nonce|invalid_grant/i, addErrorMessages.expired],
  [/application not found/i, addErrorMessages.unconfigured],
];

const NETWORK_CODES = new Set(['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT']);

const isNetworkFailure = (shape: ErrorShape, message: string): boolean => {
  if (shape.response) return false;
  if (typeof shape.code === 'string' && NETWORK_CODES.has(shape.code)) {
    return true;
  }

  return /network error|timeout of/i.test(message);
};

const fromStatus = (status: number | null): MessageDescriptor => {
  if (status === 400 || status === 401 || status === 409 || status === 422) {
    return addErrorMessages.expired;
  }

  return addErrorMessages.generic;
};

export const addAccountErrorMessage = (
  error: unknown,
): MessageDescriptor | string => {
  const shape = asShape(error);

  const serverText = shape.response?.data?.error;
  if (hasHangul(serverText)) return serverText;

  const message = typeof shape.message === 'string' ? shape.message : '';
  const exact = EXACT_MESSAGES[message];
  if (exact) return exact;

  if (hasHangul(message)) return message;

  if (isNetworkFailure(shape, message)) return addErrorMessages.network;

  const matched = PATTERNS.find(([pattern]) => pattern.test(message));
  if (matched) return matched[1];

  return fromStatus(statusOf(shape));
};

export const describeAddAccountError = (
  error: unknown,
  intl: IntlShape,
): string => {
  const message = addAccountErrorMessage(error);

  return typeof message === 'string' ? message : intl.formatMessage(message);
};
