import { IntlProvider } from 'react-intl';

import { fireEvent, render, screen } from '@testing-library/react';

import {
  DRAWER_WIDTH_DEFAULT,
  DRAWER_WIDTH_MAX,
  DRAWER_WIDTH_MIN,
  DRAWER_WIDTH_STORAGE_KEY,
  DeckDrawerResizer,
  clampDrawerWidth,
  readStoredDrawerWidth,
} from '../deck_drawer_resizer';

const renderResizer = () =>
  render(
    <IntlProvider locale='en'>
      <DeckDrawerResizer />
    </IntlProvider>,
  );

const cssWidth = () =>
  document.body.style.getPropertyValue('--deck-drawer-width');

describe('clampDrawerWidth', () => {
  it('keeps the width between the limits', () => {
    expect(clampDrawerWidth(10)).toBe(DRAWER_WIDTH_MIN);
    expect(clampDrawerWidth(5000)).toBe(DRAWER_WIDTH_MAX);
    expect(clampDrawerWidth(500.4)).toBe(500);
  });

  it('falls back to the default for garbage', () => {
    expect(clampDrawerWidth(Number('wide'))).toBe(DRAWER_WIDTH_DEFAULT);
  });
});

describe('readStoredDrawerWidth', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('uses the default when nothing is stored', () => {
    expect(readStoredDrawerWidth()).toBe(DRAWER_WIDTH_DEFAULT);
  });

  it('clamps a stored value that is out of range', () => {
    localStorage.setItem(DRAWER_WIDTH_STORAGE_KEY, '99999');

    expect(readStoredDrawerWidth()).toBe(DRAWER_WIDTH_MAX);
  });

  it('survives a storage that throws (Safari private mode)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });

    expect(readStoredDrawerWidth()).toBe(DRAWER_WIDTH_DEFAULT);
  });
});

describe('<DeckDrawerResizer />', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('applies the stored width and clears it when the deck goes away', () => {
    localStorage.setItem(DRAWER_WIDTH_STORAGE_KEY, '520');

    const { unmount } = renderResizer();

    expect(cssWidth()).toBe('520px');

    unmount();

    expect(cssWidth()).toBe('');
  });

  it('resizes with the arrow keys and remembers the result', () => {
    renderResizer();
    const handle = screen.getByRole('separator');

    fireEvent.keyDown(handle, { key: 'ArrowRight' });

    expect(cssWidth()).toBe(`${DRAWER_WIDTH_DEFAULT + 20}px`);
    expect(localStorage.getItem(DRAWER_WIDTH_STORAGE_KEY)).toBe(
      String(DRAWER_WIDTH_DEFAULT + 20),
    );
    expect(handle.getAttribute('aria-valuenow')).toBe(
      String(DRAWER_WIDTH_DEFAULT + 20),
    );

    fireEvent.keyDown(handle, { key: 'Home' });

    expect(cssWidth()).toBe(`${DRAWER_WIDTH_MIN}px`);
  });

  it('follows the pointer while dragging and saves on release', () => {
    renderResizer();
    const handle = screen.getByRole('separator');

    fireEvent.pointerDown(handle, { button: 0, clientX: 400 });
    fireEvent.pointerMove(window, { clientX: 500 });

    expect(cssWidth()).toBe(`${DRAWER_WIDTH_DEFAULT + 100}px`);
    expect(document.body.classList.contains('deck-drawer-resizing')).toBe(true);

    fireEvent.pointerUp(window, { clientX: 500 });

    expect(localStorage.getItem(DRAWER_WIDTH_STORAGE_KEY)).toBe(
      String(DRAWER_WIDTH_DEFAULT + 100),
    );
    expect(document.body.classList.contains('deck-drawer-resizing')).toBe(
      false,
    );
  });

  it('goes back to the default width on double click', () => {
    localStorage.setItem(DRAWER_WIDTH_STORAGE_KEY, '650');
    renderResizer();

    fireEvent.doubleClick(screen.getByRole('separator'));

    expect(cssWidth()).toBe(`${DRAWER_WIDTH_DEFAULT}px`);
  });
});
