import { IntlProvider } from 'react-intl';

import { MemoryRouter, useHistory, useLocation } from 'react-router-dom';

import { Provider } from 'react-redux';


import { fireEvent, render, screen } from '@testing-library/react';
import type { Location } from 'history';

import { store } from 'mastodon/store';

import { TIMELINE_TAB_PATHS, TimelineTabs } from '../timeline_tabs';

interface Seen {
  location?: Location;
  action?: string;
}

const LocationSpy: React.FC<{ seen: Seen }> = ({ seen }) => {
  seen.location = useLocation();
  seen.action = useHistory().action;
  return null;
};

const renderTabs = (path: string, onActiveClick = vi.fn()) => {
  const seen: Seen = {};

  const result = render(
    <Provider store={store}>
    <IntlProvider locale='en'>
      <MemoryRouter initialEntries={['/notifications', path]} initialIndex={1}>
        <TimelineTabs onActiveClick={onActiveClick} />
        <LocationSpy seen={seen} />
      </MemoryRouter>
    </IntlProvider>
    </Provider>,
  );

  return { ...result, seen, onActiveClick };
};

describe('<TimelineTabs />', () => {
  it('marks the tab for the current path', () => {
    renderTabs('/public');

    expect(
      screen.getByRole('tab', { name: 'Public' }).getAttribute('aria-selected'),
    ).toBe('true');
    expect(
      screen.getByRole('tab', { name: 'Home' }).getAttribute('aria-selected'),
    ).toBe('false');
  });

  it('offers only the home and public tabs', () => {
    renderTabs('/home');

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(
      ['Home', 'Public'],
    );
  });

  it('counts every tab as "home" for the sidebar and the bottom bar', () => {
    expect(TIMELINE_TAB_PATHS).toEqual(['/home', '/timelines/home', '/public']);
  });

  it('switches tabs without adding a history entry', () => {
    const { seen } = renderTabs('/home');

    fireEvent.click(screen.getByRole('tab', { name: 'Public' }));

    expect(seen.location?.pathname).toBe('/public');
    expect(seen.action).toBe('REPLACE');
  });

  it('calls onActiveClick instead of navigating when the active tab is tapped', () => {
    const { seen, onActiveClick } = renderTabs('/home');
    const before = seen.location?.key;

    fireEvent.click(screen.getByRole('tab', { name: 'Home' }));

    expect(onActiveClick).toHaveBeenCalledTimes(1);
    expect(seen.location?.key).toBe(before);
  });
});
