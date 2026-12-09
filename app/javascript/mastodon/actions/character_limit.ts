import type { AppDispatch } from 'mastodon/store';

import { fetchServer } from './server';

const OVER_CHARACTER_LIMIT =
  /최대 \d+자까지 입력할 수 있습니다|character limit of \d+ exceeded/;

export const isOverCharacterLimitError = (error: unknown): boolean => {
  const response = (
    error as
      | { response?: { status?: number; data?: { error?: unknown } } }
      | undefined
  )?.response;
  const message = response?.data?.error;

  return (
    response?.status === 422 &&
    typeof message === 'string' &&
    OVER_CHARACTER_LIMIT.test(message)
  );
};

export const refreshLimitsAfterRejection =
  (error: unknown) => (dispatch: AppDispatch) => {
    if (isOverCharacterLimitError(error)) dispatch(fetchServer());
  };
