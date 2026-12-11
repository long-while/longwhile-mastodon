import { act, renderHook } from '@testing-library/react';

import { keyboardViewportBox, useKeyboardViewport } from '../use_keyboard_viewport';

describe('keyboardViewportBox', () => {
  it('fits the room to the part above the keyboard, where iOS moved the visible part', () => {
    expect(
      keyboardViewportBox(860, { height: 520, offsetTop: 340, scale: 1 }),
    ).toEqual({ top: 340, height: 520 });
  });

  it('ignores the address bar folding and pinch zoom', () => {
    expect(keyboardViewportBox(860, { height: 800, offsetTop: 0, scale: 1 })).toBeNull();
    expect(keyboardViewportBox(860, { height: 430, offsetTop: 0, scale: 2 })).toBeNull();
  });

  it('ignores a layout viewport stretched by a page wider than the screen', () => {
    expect(
      keyboardViewportBox(1718, { height: 860, offsetTop: 0, scale: 1, width: 400 }, 799),
    ).toBeNull();
    expect(
      keyboardViewportBox(860, { height: 520, offsetTop: 0, scale: 1, width: 400 }, 400),
    ).toEqual({ top: 0, height: 520 });
  });
});

describe('useKeyboardViewport', () => {
  const viewport = Object.assign(new EventTarget(), { height: 860, offsetTop: 0, scale: 1 });
  const room = document.createElement('div');
  const ref = { current: room };

  const move = (height: number, offsetTop: number) => {
    viewport.height = height;
    viewport.offsetTop = offsetTop;
    viewport.dispatchEvent(new Event('resize'));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 860, configurable: true });
    room.getBoundingClientRect = () => ({ top: 60, left: 0, width: 390, height: 800 }) as DOMRect;
    viewport.height = 860;
    viewport.offsetTop = 0;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('pins the room to the visible part above the keyboard', () => {
    const { unmount } = renderHook(() => useKeyboardViewport(ref));
    act(() => { move(520, 340); });
    expect(room.style.getPropertyValue('--lw-vv-top')).toBe('340px');
    expect(room.style.getPropertyValue('--lw-vv-height')).toBe('520px');
    expect(room.style.getPropertyValue('--lw-room-width')).toBe('390px');
    unmount();
  });

  it('ignores document scrolling, so moving the room cannot feed back into it', () => {
    const { unmount } = renderHook(() => useKeyboardViewport(ref));
    act(() => { move(520, 340); });
    Object.defineProperty(window, 'scrollY', { value: 200, configurable: true });
    act(() => { window.dispatchEvent(new Event('scroll')); });
    act(() => { viewport.dispatchEvent(new Event('scroll')); });
    expect(room.style.getPropertyValue('--lw-vv-top')).toBe('340px');
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    unmount();
  });

  it('goes back down to where the room sat before letting it rejoin the page', () => {
    const { result, unmount } = renderHook(() => useKeyboardViewport(ref));
    act(() => { move(520, 340); });
    act(() => { move(860, 0); });
    expect(room.style.getPropertyValue('--lw-vv-top')).toBe('60px');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current).toBe(false);
    expect(room.style.getPropertyValue('--lw-vv-top')).toBe('');
    expect(room.style.getPropertyValue('--lw-room-width')).toBe('');
    unmount();
  });

  it('fits again when the keyboard comes back while it was still going down', () => {
    const { result, unmount } = renderHook(() => useKeyboardViewport(ref));
    act(() => { move(520, 400); });
    act(() => { move(860, 0); });
    expect(room.style.getPropertyValue('--lw-vv-height')).toBe('800px');
    act(() => { move(520, 400); });
    expect(room.style.getPropertyValue('--lw-vv-height')).toBe('520px');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current).toBe(true);
    expect(room.style.getPropertyValue('--lw-vv-height')).toBe('520px');
    unmount();
  });

  it('follows iOS dragging the page around without the keyboard curve', () => {
    const { unmount } = renderHook(() => useKeyboardViewport(ref));
    act(() => { move(520, 400); });
    act(() => { vi.advanceTimersByTime(1000); });
    vi.setSystemTime(Date.now() + 1000);
    act(() => { move(520, 450); });
    expect(room.style.transition).toBe('none');
    unmount();
  });
});
