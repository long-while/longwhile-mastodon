import { AxiosError, AxiosHeaders } from 'axios';

import { showAlertForError } from '../alerts';

vi.mock('mastodon/utils/server_availability', () => ({
  isServerUnavailable: vi.fn(() => false),
}));

const responseError = (
  status: number,
  data?: unknown,
  headers: Record<string, string> = {},
) =>
  new AxiosError('failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    statusText: '',
    data,
    headers: new AxiosHeaders(headers),
    config: { headers: new AxiosHeaders() },
  });

const payloadOf = (error: unknown) =>
  showAlertForError(error).payload as {
    title?: unknown;
    message: unknown;
  };

const messageId = (error: unknown) => {
  const { message } = payloadOf(error);
  return typeof message === 'string' ? message : (message as { id: string }).id;
};

describe('showAlertForError', () => {
  it.each([
    [400, 'alert.bad_request.message'],
    [418, 'alert.bad_request.message'],
    [401, 'alert.unauthorized.message'],
    [403, 'alert.forbidden.message'],
    [404, 'alert.not_found.message'],
    [410, 'alert.not_found.message'],
    [409, 'alert.conflict.message'],
    [413, 'alert.too_large.message'],
    [422, 'alert.unprocessable.message'],
    [429, 'alert.rate_limited.message_no_time'],
    [500, 'alert.server_failed.message'],
    [502, 'alert.server_error.message'],
    [503, 'alert.server_error.message'],
    [504, 'alert.server_error.message'],
  ])('maps %i to %s without a numeric title', (status, id) => {
    const payload = payloadOf(responseError(status, { error: 'English' }));

    expect(messageId(responseError(status, { error: 'English' }))).toBe(id);
    expect(typeof payload.title).not.toBe('string');
  });

  it('handles an empty body (HTTP/2 has no status text)', () => {
    expect(messageId(responseError(413, ''))).toBe('alert.too_large.message');
  });

  it('detects CSRF failures on 422', () => {
    expect(
      messageId(
        responseError(422, { error: "Can't verify CSRF token authenticity." }),
      ),
    ).toBe('alert.session_expired.message');
  });

  it('detects unsupported media and thumbnail failures on 422', () => {
    expect(
      messageId(
        responseError(422, {
          error: 'File type of uploaded media could not be verified',
        }),
      ),
    ).toBe('alert.unsupported_media.message');
    expect(
      messageId(responseError(422, { error: 'Error processing thumbnail' })),
    ).toBe('alert.media_processing.message');
  });

  it('shows server text that contains Hangul', () => {
    expect(
      payloadOf(responseError(403, { error: '권한이 없습니다.' })).message,
    ).toBe('권한이 없습니다.');
  });

  it('strips a leading validation prefix from Korean server text', () => {
    expect(
      payloadOf(
        responseError(422, {
          error: '데이터 검증에 실패하였습니다: 이름이 너무 깁니다',
        }),
      ).message,
    ).toBe('이름이 너무 깁니다');
  });

  it('shows Korean server text for 5xx instead of the generic message', () => {
    expect(
      payloadOf(responseError(503, { error: '번역 한도를 넘었습니다.' }))
        .message,
    ).toBe('번역 한도를 넘었습니다.');
  });

  it('shows the retry time when the rate limit reset header exists', () => {
    const payload = showAlertForError(
      responseError(429, {}, { 'x-ratelimit-reset': '2026-12-09T10:00:00Z' }),
    ).payload as { message: { id: string }; values: { retry_time: Date } };

    expect(payload.message.id).toBe('alert.rate_limited.message');
    expect(payload.values.retry_time).toBeInstanceOf(Date);
  });

  it('ignores a skipped 404', () => {
    expect(showAlertForError(responseError(404, {}), true).type).toBe(
      'alerts/ignore',
    );
  });

  it('ignores gateway errors while the server is flagged unavailable', async () => {
    const { isServerUnavailable } = await import(
      'mastodon/utils/server_availability'
    );
    vi.mocked(isServerUnavailable).mockReturnValueOnce(true);

    expect(showAlertForError(responseError(502, '')).type).toBe(
      'alerts/ignore',
    );
  });

  it('falls back to the unexpected message for unknown errors', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const payload = payloadOf(new Error('boom')) as {
      title: { id: string };
      message: { id: string };
    };

    expect(payload.title.id).toBe('alert.unexpected.title');
    expect(payload.message.id).toBe('alert.unexpected.message');
    spy.mockRestore();
  });
});
