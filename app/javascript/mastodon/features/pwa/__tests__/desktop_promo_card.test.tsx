import { Provider } from 'react-redux';

import { changeLayout } from 'mastodon/actions/app';
import { SETTING_CHANGE } from 'mastodon/actions/settings';
import { store } from 'mastodon/store';
import { fireEvent, render, screen } from 'mastodon/test_helpers';

import { DesktopPromoCard } from '../components/desktop_promo_card';

const renderCard = () =>
  render(
    <Provider store={store}>
      <DesktopPromoCard />
    </Provider>,
  );

beforeEach(() => {
  localStorage.clear();
  store.dispatch(changeLayout({ layout: 'single-column' }));
  store.dispatch({
    type: SETTING_CHANGE,
    path: ['pwa', 'installedAt'],
    value: undefined,
  });
});

describe('<DesktopPromoCard />', () => {
  it('shows the web app notice with a QR code of this server', () => {
    renderCard();

    expect(screen.getByRole('complementary').textContent).toContain(
      'mobile web app',
    );
    expect(screen.getByRole('img').getAttribute('src')).toBe('/webapp-qr');
  });

  it('links the edition name to the creator page in a new tab', () => {
    renderCard();

    const link = screen.getByRole('link', { name: 'Longwhile Edition' });
    expect(link.getAttribute('href')).toBe('https://kre.pe/QTRx');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('closes for this round and records it in the browser', () => {
    renderCard();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('complementary')).toBeNull();
    expect(
      JSON.parse(localStorage.getItem('lw:pwa:desktop-promo') ?? '{}'),
    ).toMatchObject({ rounds: 1 });
  });

  it('stays hidden once the account opened the installed app', () => {
    store.dispatch({
      type: SETTING_CHANGE,
      path: ['pwa', 'installedAt'],
      value: '2026-12-05T00:00:00.000Z',
    });

    renderCard();

    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('stays hidden in the mobile layout', () => {
    store.dispatch(changeLayout({ layout: 'mobile' }));

    renderCard();

    expect(screen.queryByRole('complementary')).toBeNull();
  });
});
