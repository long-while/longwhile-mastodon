import { MemoryRouter, useLocation } from 'react-router';

import { Provider } from 'react-redux';

import { changeLayout } from 'mastodon/actions/app';
import { importAccounts } from 'mastodon/actions/importer/accounts';
import type { ApiAccountJSON } from 'mastodon/api_types/accounts';
import { store } from 'mastodon/store';
import { fireEvent, render, screen } from 'mastodon/test_helpers';

import { ColumnHeader } from '../column_header';

const fakeIcon = () => <span />;

const LocationProbe: React.FC = () => (
  <output data-testid='location'>{useLocation().pathname}</output>
);

const renderHeader = (
  props: Partial<React.ComponentProps<typeof ColumnHeader>>,
) =>
  render(
    <Provider store={store}>
      <ColumnHeader
        title='Home'
        icon='home'
        iconComponent={fakeIcon}
        {...props}
      />
    </Provider>,
  );

describe('<ColumnHeader /> menu avatar', () => {
  beforeAll(() => {
    store.dispatch(
      importAccounts({
        accounts: [
          {
            id: '123',
            username: 'me',
            acct: 'me',
            display_name: 'Me',
            note: '',
            emojis: [],
            fields: [],
            avatar: '/avatar.png',
            avatar_static: '/avatar.png',
          } as unknown as ApiAccountJSON,
        ],
      }),
    );
  });

  beforeEach(() => {
    store.dispatch(changeLayout({ layout: 'mobile' }));
  });

  it('puts the avatar beside the title on mobile', () => {
    renderHeader({});

    expect(screen.getByRole('button', { name: 'Menu' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
  });

  it('swaps the title for tabs and keeps it for screen readers', () => {
    renderHeader({ tabs: <nav>tabs</nav> });

    expect(screen.getByRole('button', { name: 'Menu' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Home' })).toBeNull();
    expect(screen.getByRole('navigation').textContent).toBe('tabs');
    expect(screen.getByRole('heading').textContent).toContain('Home');
  });

  it('names the heading after the title alone when tabs are present', () => {
    renderHeader({ tabs: <a href='/public'>Live feeds</a> });

    expect(screen.getByRole('heading', { name: 'Home' })).toBeTruthy();
  });

  it('still offers the avatar on a header without a title', () => {
    renderHeader({ title: undefined });

    expect(screen.getByRole('button', { name: 'Menu' })).toBeTruthy();
  });

  it('shows only the back arrow on a title-less screen such as compose', () => {
    renderHeader({ title: undefined, showBackButton: true });

    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
  });

  it('leaves the spot to the back button', () => {
    renderHeader({ showBackButton: true });

    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
  });

  it('shows no avatar outside the mobile layout', () => {
    store.dispatch(changeLayout({ layout: 'single-column' }));

    renderHeader({});

    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Home' })).toBeTruthy();
  });
});

describe('<ColumnHeader /> back button on sub-pages', () => {
  const renderAt = (
    path: string,
    props: Partial<React.ComponentProps<typeof ColumnHeader>> = {},
    { signedIn = true }: { signedIn?: boolean } = {},
  ) =>
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={[path]}>
          <ColumnHeader
            title='Bookmarks'
            icon='bookmarks'
            iconComponent={fakeIcon}
            {...props}
          />
          <LocationProbe />
        </MemoryRouter>
      </Provider>,
      { signedIn },
    );

  it('shows a back arrow instead of the avatar on a screen the bottom bar does not reach', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderAt('/bookmarks');

    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
    expect(
      screen.getByRole('heading').classList.contains('column-header--subpage'),
    ).toBe(true);
  });

  it('covers bookmark folders too', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderAt('/bookmarks/4');
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
  });

  it('keeps the avatar on bottom-bar roots', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderAt('/notifications');

    expect(screen.getByRole('button', { name: 'Menu' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  it('does not add a back arrow on desktop layouts', () => {
    store.dispatch(changeLayout({ layout: 'single-column' }));

    renderAt('/bookmarks');

    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
  });

  it('treats explore as a sub-page for signed-in people (the bottom bar does not reach it)', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderAt('/explore/suggestions');

    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
  });

  it('keeps onboarding free of a back arrow that would only lead back to itself', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderAt('/start');

    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Menu' })).toBeTruthy();
  });

  it('adds no back arrow for signed-out visitors (their landing page is /explore or /about)', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderAt('/explore', {}, { signedIn: false });

    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(
      screen.getByRole('heading').classList.contains('column-header--subpage'),
    ).toBe(false);
  });

  it('goes up to the parent screen when opened directly', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderAt('/lists/3/members');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.getByTestId('location').textContent).toBe('/lists/3');
  });

  it('steps back through the history when it came from inside the app', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    render(
      <Provider store={store}>
        <MemoryRouter
          initialEntries={[
            '/notifications',
            { pathname: '/lists/3/members', state: { fromMastodon: true } },
          ]}
          initialIndex={1}
        >
          <ColumnHeader title='Members' icon='list' iconComponent={fakeIcon} />
          <LocationProbe />
        </MemoryRouter>
      </Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.getByTestId('location').textContent).toBe('/notifications');
  });

  it('goes home from a screen without an obvious parent when opened directly', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderAt('/favourites');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));

    expect(screen.getByTestId('location').textContent).toBe('/');
  });

  it('is a plain button so it never submits a surrounding form', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderAt('/bookmarks');

    expect(
      screen.getByRole('button', { name: 'Back' }).getAttribute('type'),
    ).toBe('button');
  });

  it('does not add a back arrow in the deck', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderAt('/bookmarks', { multiColumn: true });

    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });
});

describe('<ColumnHeader /> install button on the mobile web', () => {
  const settings = <span>column settings</span>;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('replaces the column settings button with "Install app" on tabbed headers', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderHeader({ tabs: <nav>tabs</nav>, children: settings });

    expect(screen.getByRole('button', { name: 'Install app' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show settings' })).toBeNull();
  });

  it('keeps the column settings button on desktop', () => {
    store.dispatch(changeLayout({ layout: 'single-column' }));

    renderHeader({ tabs: <nav>tabs</nav>, children: settings });

    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Show settings' })).toBeTruthy();
  });

  it('keeps the column settings button inside the installed app', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('standalone'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    renderHeader({ tabs: <nav>tabs</nav>, children: settings });

    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Show settings' })).toBeTruthy();
  });

  it('leaves headers without tabs alone', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderHeader({ children: settings });

    expect(screen.queryByRole('button', { name: 'Install app' })).toBeNull();
  });
});
