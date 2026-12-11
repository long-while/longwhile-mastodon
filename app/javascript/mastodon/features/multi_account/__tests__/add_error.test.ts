import { describe, expect, it } from 'vitest';

import {
  OAUTH_POPUP_CLOSED,
  addAccountErrorMessage,
  addErrorMessages,
} from '../add_error';
import { REDIRECT_MINT_FAILED } from '../redirect_flow';

describe('addAccountErrorMessage', () => {
  it('shows a Korean server text as it is', () => {
    const error = {
      message: 'Request failed with status code 503',
      response: {
        status: 503,
        data: { error: '계정 전환 기능이 아직 설정되지 않았습니다.' },
      },
    };

    expect(addAccountErrorMessage(error)).toBe(
      '계정 전환 기능이 아직 설정되지 않았습니다.',
    );
  });

  it('never shows axios english', () => {
    expect(
      addAccountErrorMessage({ message: 'Network Error', code: 'ERR_NETWORK' }),
    ).toBe(addErrorMessages.network);
    expect(
      addAccountErrorMessage({
        message: 'timeout of 15000ms exceeded',
        code: 'ECONNABORTED',
      }),
    ).toBe(addErrorMessages.network);
    expect(
      addAccountErrorMessage({
        message: 'Request failed with status code 503',
        response: { status: 503, data: {} },
      }),
    ).toBe(addErrorMessages.generic);
  });

  it.each([
    ['OAuth authorization timed out. Please try again.', 'timeout'],
    ['Failed to open popup window', 'popupOpenFailed'],
    ['Failed to navigate popup window', 'popupOpenFailed'],
    ['OAuth authorization was cancelled.', 'closed'],
    ['access_denied', 'closed'],
    ['Callback handler was cleaned up', 'closed'],
    [OAUTH_POPUP_CLOSED, 'closed'],
    ['Invalid state or nonce', 'expired'],
    ['The provided authorization grant is invalid_grant', 'expired'],
    ['Multi-account OAuth application not found', 'unconfigured'],
    [REDIRECT_MINT_FAILED, 'redirectMintFailed'],
    ['Unknown error', 'generic'],
  ] as const)('maps %s', (message, key) => {
    expect(addAccountErrorMessage(new Error(message))).toBe(
      addErrorMessages[key],
    );
  });

  it('treats a rejected consume without text as an expired request', () => {
    expect(
      addAccountErrorMessage({
        message: 'x',
        status: 401,
        response: undefined,
      }),
    ).toBe(addErrorMessages.expired);
  });

  it('falls back for non-error values', () => {
    expect(addAccountErrorMessage(undefined)).toBe(addErrorMessages.generic);
    expect(addAccountErrorMessage('boom')).toBe(addErrorMessages.generic);
  });
});
