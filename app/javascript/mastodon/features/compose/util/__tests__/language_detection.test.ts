import { afterEach, describe, expect, it, vi } from 'vitest';

import { debouncedGuess } from '../language_detection';

const lande = vi.fn(() => [['kor', 0.95]]);

vi.mock('lande', () => ({ default: lande }));

const LONG_KOREAN = '오늘은 날씨가 정말 좋아서 산책을 다녀왔습니다';

describe('debouncedGuess', () => {
  afterEach(() => {
    debouncedGuess.cancel();
    lande.mockClear();
  });

  it('loads the model lazily and reports the guess', async () => {
    const setGuess = vi.fn();

    debouncedGuess(LONG_KOREAN, setGuess);
    await vi.waitFor(() => {
      expect(setGuess).toHaveBeenCalledWith('ko');
    });
  });

  it('drops a guess that finishes after it was cancelled', async () => {
    const setGuess = vi.fn();

    debouncedGuess(LONG_KOREAN, setGuess);
    debouncedGuess.cancel();
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(setGuess).not.toHaveBeenCalled();
  });

  it('does not load the model for short text', async () => {
    const setGuess = vi.fn();

    debouncedGuess('짧은 글', setGuess);
    await vi.waitFor(() => {
      expect(setGuess).toHaveBeenCalledWith('');
    });
    expect(lande).not.toHaveBeenCalled();
  });
});
