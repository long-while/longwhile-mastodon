import { Provider } from 'react-redux';

import { act } from '@testing-library/react';

import { changeLayout } from 'mastodon/actions/app';
import { store } from 'mastodon/store';
import { render, screen } from 'mastodon/test_helpers';

import {
  compactDate,
  DetailedStatusDateTime,
} from '../detailed_status_datetime';

const SEPT_29 = new Date(2026, 8, 29, 9, 9);

const renderAt = (layout: 'mobile' | 'single-column' | 'multi-column') => {
  act(() => {
    store.dispatch(changeLayout({ layout }));
  });

  return render(
    <Provider store={store}>
      <DetailedStatusDateTime value={SEPT_29} />
    </Provider>,
  );
};

describe('compactDate', () => {
  it('pads month and day', () => {
    expect(compactDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(compactDate(SEPT_29)).toBe('2026-09-29');
  });
});

describe('<DetailedStatusDateTime />', () => {
  it('shortens the date on the mobile layout', () => {
    renderAt('mobile');

    expect(screen.getByText('2026-09-29')).toBeTruthy();
    expect(screen.queryByText(/September/)).toBeNull();
  });

  it.each(['single-column', 'multi-column'] as const)(
    'keeps the long date on the PC %s layout',
    (layout) => {
      renderAt(layout);

      expect(screen.getByText(/September 29, 2026/)).toBeTruthy();
      expect(screen.queryByText('2026-09-29')).toBeNull();
    },
  );
});

describe('<DetailedStatusDateTime /> with a broken date', () => {
  it('does not throw on the mobile layout', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    act(() => {
      store.dispatch(changeLayout({ layout: 'mobile' }));
    });

    expect(() =>
      render(
        <Provider store={store}>
          <DetailedStatusDateTime value={new Date('not a date')} />
        </Provider>,
      ),
    ).not.toThrow();
  });
});
