import { IntlProvider } from 'react-intl';

import { MemoryRouter, useHistory } from 'react-router-dom';

import { Provider } from 'react-redux';

import { act, render } from '@testing-library/react';

import { IdentityContext } from 'mastodon/identity_context';
import { store } from 'mastodon/store';
import { peekSourceFor } from 'mastodon/utils/tab_panes';

import { TimelineKeepAlive } from '../timeline_keep_alive';

const { mounts, unmounts } = vi.hoisted(() => ({
  mounts: { home: 0, public: 0 },
  unmounts: { home: 0, public: 0 },
}));

vi.mock('../../util/async-components', async () => {
  const { createElement, useEffect } = await import('react');
  const { useTabPaneHidden } = await import('../../util/tab_pane_context');

  const createPane = (name: 'home' | 'public') => {
    const Pane = () => {
      const hidden = useTabPaneHidden();

      useEffect(() => {
        mounts[name] += 1;

        return () => {
          unmounts[name] += 1;
        };
      }, []);

      return createElement(
        'div',
        { className: 'column', 'data-testid': name, 'data-hidden': String(hidden) },
        createElement(
          'div',
          { role: 'feed' },
          createElement('article', { 'data-id': '1' }),
        ),
      );
    };

    return { default: Pane };
  };

  const home = createPane('home');
  const pub = createPane('public');

  return {
    HomeTimeline: () => Promise.resolve(home),
    Firehose: () => Promise.resolve(pub),
  };
});

let history: ReturnType<typeof useHistory>;

const HistorySpy: React.FC = () => {
  history = useHistory();
  return null;
};

const identity = (signedIn: boolean) => ({
  signedIn,
  accountId: signedIn ? '1' : undefined,
  disabledAccountId: undefined,
  permissions: 0,
});

const renderAt = async (path: string, signedIn = true) => {
  const view = render(
    <Provider store={store}>
      <IntlProvider locale='en'>
        <IdentityContext.Provider value={identity(signedIn)}>
          <MemoryRouter initialEntries={[path]}>
            <HistorySpy />
            <TimelineKeepAlive />
          </MemoryRouter>
        </IdentityContext.Provider>
      </IntlProvider>
    </Provider>,
  );

  await act(async () => {
    await Promise.resolve();
  });

  return view;
};

const goTo = async (path: string) => {
  await act(async () => {
    history.replace(path);
    await Promise.resolve();
  });
};

const pane = (container: HTMLElement, name: string) =>
  container.querySelector<HTMLElement>(`[data-timeline="${name}"]`);

beforeEach(() => {
  mounts.home = 0;
  mounts.public = 0;
  unmounts.home = 0;
  unmounts.public = 0;
});

describe('<TimelineKeepAlive />', () => {
  it('draws only the tab that is open at first', async () => {
    const { container } = await renderAt('/home');

    expect(pane(container, 'home')).not.toBeNull();
    expect(pane(container, 'public')).toBeNull();
  });

  it('opens on the public tab for /public', async () => {
    const { container } = await renderAt('/public');

    expect(pane(container, 'public')).not.toBeNull();
    expect(pane(container, 'home')).toBeNull();
  });

  it('treats the old home address like the home tab', async () => {
    const { container } = await renderAt('/timelines/home');

    expect(pane(container, 'home')?.className).not.toContain('--hidden');
  });

  it('keeps the first tab alive but hidden after opening the second', async () => {
    const { container } = await renderAt('/home');

    await goTo('/public');

    expect(pane(container, 'home')?.className).toContain('lw-tab-pane--hidden');
    expect(pane(container, 'public')?.className).not.toContain('lw-tab-pane--hidden');
    expect(mounts).toEqual({ home: 1, public: 1 });
    expect(unmounts).toEqual({ home: 0, public: 0 });
  });

  it('tells the list inside a hidden pane that it is hidden', async () => {
    const { container, getByTestId } = await renderAt('/home');
    await goTo('/public');

    expect(getByTestId('home').dataset.hidden).toBe('true');
    expect(getByTestId('public').dataset.hidden).toBe('false');
    expect(container.querySelectorAll('.lw-tab-pane')).toHaveLength(2);
  });

  it('switches back and forth without ever remounting a tab', async () => {
    await renderAt('/home');

    await goTo('/public');
    await goTo('/home');
    await goTo('/public');

    expect(mounts).toEqual({ home: 1, public: 1 });
    expect(unmounts).toEqual({ home: 0, public: 0 });
  });

  it('keeps the tab order stable so the first pane is never re-created', async () => {
    const { container } = await renderAt('/public');
    const publicPane = pane(container, 'public');

    await goTo('/home');

    expect(pane(container, 'public')).toBe(publicPane);
    expect(
      Array.from(container.querySelectorAll('[data-timeline]')).map(
        (el) => el.getAttribute('data-timeline'),
      ),
    ).toEqual(['home', 'public']);
  });

  it('offers the hidden tab to the swipe so its real page can slide in', async () => {
    await renderAt('/home');
    await goTo('/public');

    expect(peekSourceFor('timeline:home')?.element).toBeInstanceOf(HTMLElement);
    expect(peekSourceFor('timeline:public')).toBeNull();
  });

  it('only draws the open tab when signed out', async () => {
    const { container } = await renderAt('/home', false);

    await goTo('/public');

    expect(pane(container, 'home')).toBeNull();
    expect(pane(container, 'public')).not.toBeNull();
  });

  it('removes both tabs when it goes away', async () => {
    const { unmount } = await renderAt('/home');
    await goTo('/public');

    unmount();

    expect(unmounts).toEqual({ home: 1, public: 1 });
    expect(peekSourceFor('timeline:home')).toBeNull();
  });
});
