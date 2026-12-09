import { afterEach, describe, expect, it, vi } from 'vitest';

const loadWithAdvancedLayout = async (advanced: boolean) => {
  vi.resetModules();
  vi.doMock('../initial_state', () => ({ forceSingleColumn: !advanced }));
  return import('../is_mobile');
};

const setWidth = (width: number) => {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: width,
  });
};

describe('layoutFromWindow', () => {
  afterEach(() => {
    vi.doUnmock('../initial_state');
  });

  it('opens the deck on any address once the deck layout is on', async () => {
    window.history.replaceState(null, '', '/notifications');
    setWidth(1440);

    const { layoutFromWindow } = await loadWithAdvancedLayout(true);

    expect(layoutFromWindow()).toBe('multi-column');
  });

  it('stays single column when the deck layout is off', async () => {
    window.history.replaceState(null, '', '/deck/getting-started');
    setWidth(1440);

    const { layoutFromWindow } = await loadWithAdvancedLayout(false);

    expect(layoutFromWindow()).toBe('single-column');
  });

  it('falls back to the mobile layout on narrow screens even with the deck on', async () => {
    setWidth(759);

    const { layoutFromWindow } = await loadWithAdvancedLayout(true);

    expect(layoutFromWindow()).toBe('mobile');
  });
});

describe('isUserTouching', () => {
  const press = (pointerType: string) => {
    const event = new Event('pointerdown', { bubbles: true });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    document.body.dispatchEvent(event);
  };

  const loadWithPointerEvents = async () => {
    if (typeof window.PointerEvent !== 'function') {
      vi.stubGlobal('PointerEvent', class extends Event {});
    }
    vi.resetModules();
    vi.doMock('../initial_state', () => ({ forceSingleColumn: true }));
    return import('../is_mobile');
  };

  afterEach(() => {
    vi.doUnmock('../initial_state');
    vi.unstubAllGlobals();
  });

  it('follows the last pointer, so a mouse press after a touch opens dropdowns again', async () => {
    const { isUserTouching } = await loadWithPointerEvents();

    expect(isUserTouching()).toBe(false);

    press('touch');
    expect(isUserTouching()).toBe(true);

    press('mouse');
    expect(isUserTouching()).toBe(false);

    press('pen');
    expect(isUserTouching()).toBe(false);
  });
});
