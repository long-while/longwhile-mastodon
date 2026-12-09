import { describe, expect, it, vi } from 'vitest';

import {
  isOverCharacterLimitError,
  refreshLimitsAfterRejection,
} from '../character_limit';

const fetchServer = vi.fn(() => ({ type: 'server/fetch' }));

vi.mock('../server', () => ({ fetchServer: () => fetchServer() }));

const rejection = (status: number, error: string) => ({
  response: { status, data: { error } },
});

describe('isOverCharacterLimitError', () => {
  it('recognises the Korean and English validator messages', () => {
    expect(
      isOverCharacterLimitError(
        rejection(
          422,
          '유효성 검사 실패: 내용 최대 500자까지 입력할 수 있습니다',
        ),
      ),
    ).toBe(true);
    expect(
      isOverCharacterLimitError(
        rejection(
          422,
          'Validation failed: Text character limit of 500 exceeded',
        ),
      ),
    ).toBe(true);
  });

  it('ignores other failures', () => {
    expect(
      isOverCharacterLimitError(
        rejection(422, '답장하려는 게시물이 존재하지 않습니다.'),
      ),
    ).toBe(false);
    expect(
      isOverCharacterLimitError(
        rejection(500, '최대 500자까지 입력할 수 있습니다'),
      ),
    ).toBe(false);
    expect(isOverCharacterLimitError(new Error('network'))).toBe(false);
    expect(isOverCharacterLimitError(undefined)).toBe(false);
  });
});

describe('refreshLimitsAfterRejection', () => {
  it('refetches the server settings only for the limit error', () => {
    const dispatch = vi.fn();

    refreshLimitsAfterRejection(
      rejection(422, '최대 500자까지 입력할 수 있습니다'),
    )(dispatch as never);
    refreshLimitsAfterRejection(rejection(404, 'Not found'))(dispatch as never);

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith({ type: 'server/fetch' });
  });
});
