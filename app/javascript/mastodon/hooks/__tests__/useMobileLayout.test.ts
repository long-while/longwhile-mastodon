import { act, renderHook } from '@testing-library/react';

import { useMobileLayout } from '../useMobileLayout';

describe('useMobileLayout', () => {
  const original = window.innerWidth;

  afterEach(() => {
    window.innerWidth = original;
  });

  it('follows the window across the 759px boundary', () => {
    window.innerWidth = 400;
    const { result } = renderHook(() => useMobileLayout());
    expect(result.current).toBe(true);

    act(() => {
      window.innerWidth = 1024;
      window.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(false);

    act(() => {
      window.innerWidth = 700;
      window.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe(true);
  });
});
