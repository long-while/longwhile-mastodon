import { IntlProvider } from 'react-intl';

import { fireEvent, render, screen, within } from '@testing-library/react';

import type { BookmarkNoteFilter } from 'mastodon/api_types/bookmark_folders';

import { BookmarkFilterBar } from '../components/filter_bar';

vi.mock('mastodon/store', () => ({
  useAppDispatch: () => vi.fn(),
  useAppSelector: () => undefined,
}));

vi.mock('mastodon/actions/importer', () => ({
  importFetchedAccounts: vi.fn(),
}));

vi.mock('mastodon/api/bookmark_folders', () => ({
  apiGetBookmarkAuthors: () => Promise.resolve([]),
}));

vi.mock('mastodon/components/dropdown_menu', () => ({
  Dropdown: ({
    children,
    items,
    renderItem,
    onItemClick,
    title,
  }: {
    children: React.ReactNode;
    items: unknown[];
    renderItem: (
      item: unknown,
      index: number,
      handlers: {
        onClick: React.MouseEventHandler;
        onKeyUp: React.KeyboardEventHandler;
      },
    ) => React.ReactNode;
    onItemClick: (item: unknown) => void;
    title: string;
  }) => (
    <div data-testid={`dropdown-${title}`}>
      {children}
      <ul>
        {items.map((item, index) =>
          renderItem(item, index, {
            onClick: () => {
              onItemClick(item);
            },
            onKeyUp: () => undefined,
          }),
        )}
      </ul>
    </div>
  ),
}));

const renderBar = (
  props: Partial<React.ComponentProps<typeof BookmarkFilterBar>> = {},
) => {
  const handlers = {
    onSearchTextChange: vi.fn(),
    onSearchSubmit: vi.fn(),
    onSearchClear: vi.fn(),
    onOnlyMediaChange: vi.fn(),
    onAccountChange: vi.fn(),
    onNoteChange: vi.fn(),
    onClearAll: vi.fn(),
    onSelectingChange: vi.fn(),
  };

  render(
    <IntlProvider locale='en'>
      <BookmarkFilterBar
        searchText=''
        onlyMedia={false}
        filtered={false}
        selecting={false}
        {...handlers}
        {...props}
      />
    </IntlProvider>,
  );

  return handlers;
};

const noteDropdown = () => screen.getByTestId('dropdown-Filter by note');

describe('BookmarkFilterBar', () => {
  it('shows media, author and note chips with 편집 after them', () => {
    renderBar();

    const chips = screen
      .getAllByRole('button')
      .filter((button) =>
        button.className.includes('bookmark-filter-bar__chip'),
      )
      .map((button) => button.textContent);

    expect(chips[0]).toBe('Media');
    expect(chips).toContain('Note');
    expect(chips[chips.length - 1]).toBe('Edit');
  });

  it('toggles the media chip', () => {
    const { onOnlyMediaChange } = renderBar();

    fireEvent.click(screen.getByRole('button', { name: 'Media' }));

    expect(onOnlyMediaChange).toHaveBeenCalledWith(true);
  });

  it('draws a chevron on the author and note chips', () => {
    renderBar();

    const authorChip = within(
      screen.getByTestId('dropdown-Filter by author'),
    ).getAllByRole('button', { name: /All authors/ })[0];

    expect(
      authorChip?.querySelector('svg.bookmark-filter-bar__chevron'),
    ).not.toBeNull();
    expect(
      within(noteDropdown())
        .getByRole('button', { name: 'Note' })
        .querySelector('svg.bookmark-filter-bar__chevron'),
    ).not.toBeNull();
  });

  it('lets the scroller opt out of swipe navigation', () => {
    renderBar();

    const scroller = document.querySelector('.bookmark-filter-bar__scroller');

    expect(scroller?.hasAttribute('data-swipe-ignore')).toBe(true);
  });

  it.each([
    ['With note', 'with'],
    ['Without note', 'without'],
  ] as [string, BookmarkNoteFilter][])(
    'picks "%s" from the note dropdown',
    (label, value) => {
      const { onNoteChange } = renderBar();

      fireEvent.click(
        within(noteDropdown()).getByRole('button', { name: label }),
      );

      expect(onNoteChange).toHaveBeenCalledWith(value);
    },
  );

  it('clears the note with the "All" item', () => {
    const { onNoteChange } = renderBar({ note: 'with' });

    fireEvent.click(
      within(noteDropdown()).getByRole('button', { name: 'All' }),
    );

    expect(onNoteChange).toHaveBeenCalledWith(undefined);
  });

  it.each([
    ['with', 'With note'],
    ['without', 'Without note'],
  ] as [BookmarkNoteFilter, string][])(
    'labels the chip "%s" and marks it active',
    (note, label) => {
      renderBar({ note });

      const chip = noteDropdown().querySelector('.bookmark-filter-bar__chip');

      expect(chip?.textContent).toBe(label);
      expect(
        chip?.classList.contains('bookmark-filter-bar__chip--active'),
      ).toBe(true);
    },
  );

  it('keeps the note chip inactive when nothing is chosen', () => {
    renderBar();

    const chip = noteDropdown().querySelector('.bookmark-filter-bar__chip');

    expect(chip?.textContent).toBe('Note');
    expect(chip?.classList.contains('bookmark-filter-bar__chip--active')).toBe(
      false,
    );
  });

  it('shows the reset chip only when filtered', () => {
    const { onClearAll } = renderBar({ filtered: true });

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

    expect(onClearAll).toHaveBeenCalled();
  });

  it('swaps the chips for the select actions while editing', () => {
    renderBar({ selecting: true, selectActions: <span>actions</span> });

    expect(screen.getByText('actions')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Media' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
  });
});
