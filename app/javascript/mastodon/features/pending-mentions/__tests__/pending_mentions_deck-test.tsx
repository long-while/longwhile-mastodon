import { IntlProvider } from 'react-intl';

import { MemoryRouter } from 'react-router-dom';

import { Provider } from 'react-redux';

import { act, render } from '@testing-library/react';
// @ts-expect-error -- this package has no type declarations
import { ScrollContext } from 'react-router-scroll-4';

import { NOTIFICATIONS_FILTER_SET } from 'mastodon/actions/notifications';
import type * as NotificationsApi from 'mastodon/api/notifications';
import { IdentityContext } from 'mastodon/identity_context';
import { selectSettingsNotificationsQuickFilterActive } from 'mastodon/selectors/settings';
import { store } from 'mastodon/store';

vi.mock('mastodon/api/notifications', async (importOriginal) => {
  const original = await importOriginal<typeof NotificationsApi>();

  return {
    ...original,
    apiFetchNotificationGroups: () =>
      Promise.resolve({
        statuses: [],
        accounts: [],
        notifications: [],
        links: { refs: [] },
      }),
  };
});

class FakeIntersectionObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  takeRecords = vi.fn(() => []);
}
vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);

const { default: PendingMentions } = await import('../index');

const identity = {
  signedIn: true,
  accountId: '123',
  disabledAccountId: undefined,
  permissions: 0,
};

const renderPendingMentions = (props: {
  multiColumn?: boolean;
  columnId?: string;
}) =>
  render(
    <Provider store={store}>
      <IntlProvider locale='en'>
        <IdentityContext.Provider value={identity}>
          <MemoryRouter>
            <ScrollContext>
              <PendingMentions {...props} />
            </ScrollContext>
          </MemoryRouter>
        </IdentityContext.Provider>
      </IntlProvider>
    </Provider>,
  );

describe('<PendingMentions /> and the shared notification filter', () => {
  const activeFilter = () =>
    selectSettingsNotificationsQuickFilterActive(store.getState());

  beforeEach(() => {
    act(() => {
      store.dispatch({
        type: NOTIFICATIONS_FILTER_SET,
        path: ['notifications', 'quickFilter', 'active'],
        value: 'all',
      });
    });
  });

  it('narrows the shared filter to the queue on its own single-column screen', () => {
    renderPendingMentions({});

    expect(activeFilter()).toBe('noti_pending');
  });

  it('leaves the shared filter alone in the deck, where the notifications column uses it too', () => {
    renderPendingMentions({ multiColumn: true });
    renderPendingMentions({ multiColumn: true, columnId: 'pinned-uuid' });

    expect(activeFilter()).toBe('all');
  });
});
