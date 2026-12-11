import { AxiosError } from 'axios';

import { showAlert, showAlertForError } from 'mastodon/actions/alerts';
import {
  markServerUnavailable,
  resetServerAvailabilityForTests,
} from 'mastodon/utils/server_availability';

import { alertsReducer } from '../alerts';

describe('alertsReducer', () => {
  it('keeps a single copy of the same alert', () => {
    const action = showAlert({ title: 'Oops', message: 'Something broke' });
    const state = [action, action, action].reduce(alertsReducer, []);

    expect(state).toHaveLength(1);
  });

  it('replaces the older copy so the newest action and timer win', () => {
    const first = vi.fn();
    const second = vi.fn();
    const state = [
      showAlert({ message: 'Published', action: 'Open', onClick: first }),
      showAlert({ message: 'Published', action: 'Open', onClick: second }),
    ].reduce(alertsReducer, []);

    expect(state).toHaveLength(1);
    expect(state[0]?.onClick).toBe(second);
  });

  it('treats alerts with the same message descriptor as the same alert', () => {
    const descriptor = { id: 'alert.unexpected.message', defaultMessage: 'x' };
    const state = [
      showAlert({ message: descriptor }),
      showAlert({ message: { ...descriptor } }),
    ].reduce(alertsReducer, []);

    expect(state).toHaveLength(1);
  });

  it('shows at most three different alerts, dropping the oldest', () => {
    const state = ['a', 'b', 'c', 'd'].reduce<ReturnType<typeof alertsReducer>>(
      (current, message) => alertsReducer(current, showAlert({ message })),
      [],
    );

    expect(state.map((alert) => alert.message)).toEqual(['b', 'c', 'd']);
  });
});

const responseError = (
  status: number,
  data: unknown,
  statusText = '',
  headers: Record<string, string> = {},
) =>
  new AxiosError(
    `Request failed with status code ${status}`,
    AxiosError.ERR_BAD_RESPONSE,
    undefined,
    undefined,
    {
      status,
      statusText,
      data,
      headers,
      config: { headers: {} as never },
    } as never,
  );

const payloadOf = (action: ReturnType<typeof showAlertForError>) =>
  action.payload as { title?: unknown; message: { id?: string } | string };

describe('showAlertForError', () => {
  afterEach(() => {
    resetServerAvailabilityForTests();
    vi.restoreAllMocks();
  });

  it('says the server is unreachable for a network error while online', () => {
    const error = new AxiosError('Network Error', AxiosError.ERR_NETWORK);
    const action = showAlertForError(error);

    expect(action.type).toBe(showAlert.type);
    expect(payloadOf(action).title).toBeUndefined();
    expect((payloadOf(action).message as { id: string }).id).toBe(
      'alert.server_error.message',
    );
  });

  it('says the device is offline for a network error while offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const error = new AxiosError('Network Error', AxiosError.ERR_NETWORK);
    const action = showAlertForError(error);

    expect((payloadOf(action).message as { id: string }).id).toBe(
      'alert.offline.message',
    );
  });

  it.each([500, 502, 503, 504])(
    'never uses a bare number as the title for a %i',
    (status) => {
      const action = showAlertForError(
        responseError(status, '<html>Bad Gateway</html>', 'Bad Gateway'),
      );

      expect(action.type).toBe(showAlert.type);
      expect(payloadOf(action).title).toBeUndefined();
      expect((payloadOf(action).message as { id: string }).id).toBe(
        status === 500
          ? 'alert.server_failed.message'
          : 'alert.server_error.message',
      );
    },
  );

  it('does not crash when a 5xx has no body', () => {
    const action = showAlertForError(responseError(500, undefined));

    expect((payloadOf(action).message as { id: string }).id).toBe(
      'alert.server_failed.message',
    );
  });

  it.each([502, 503, 504])(
    'stays quiet about a %i while the maintenance notice is up',
    (status) => {
      markServerUnavailable();
      const action = showAlertForError(responseError(status, '<html/>'));

      expect(action.type).not.toBe(showAlert.type);
    },
  );

  it('stays quiet about a network error while the maintenance notice is up', () => {
    markServerUnavailable();
    const error = new AxiosError('Network Error', AxiosError.ERR_NETWORK);

    expect(showAlertForError(error).type).not.toBe(showAlert.type);
  });

  it('still reports a 500 from the app itself while the notice is up', () => {
    markServerUnavailable();
    const action = showAlertForError(responseError(500, { error: 'boom' }));

    expect(action.type).toBe(showAlert.type);
  });

  it('keeps a Korean server-provided message for a 4xx, with no numeric title', () => {
    const action = showAlertForError(
      responseError(422, { error: '이름이 너무 깁니다.' }, 'Unprocessable'),
    );

    expect(payloadOf(action)).toEqual({ message: '이름이 너무 깁니다.' });
  });

  it('replaces an English server message with a Korean default', () => {
    const action = showAlertForError(
      responseError(422, { error: 'Validation failed' }, 'Unprocessable'),
    );

    expect((payloadOf(action).message as { id: string }).id).toBe(
      'alert.unprocessable.message',
    );
    expect(payloadOf(action).title).toBeUndefined();
  });

  it('uses the per-status default for a 4xx without a message', () => {
    const action = showAlertForError(responseError(403, '', 'Forbidden'));

    expect((payloadOf(action).message as { id: string }).id).toBe(
      'alert.forbidden.message',
    );
    expect(payloadOf(action).title).toBeUndefined();
  });

  it('keeps the rate limit alert', () => {
    const action = showAlertForError(
      responseError(429, {}, 'Too Many', {
        'x-ratelimit-reset': '2026-12-07T00:00:00Z',
      }),
    );

    expect((payloadOf(action).message as { id: string }).id).toBe(
      'alert.rate_limited.message',
    );
  });

  it('ignores a 404 when asked to', () => {
    const action = showAlertForError(responseError(404, {}), true);

    expect(action.type).not.toBe(showAlert.type);
  });
});
