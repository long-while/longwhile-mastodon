import { Provider } from 'react-redux';

import { act } from '@testing-library/react';

import { changeLayout } from 'mastodon/actions/app';
import { store } from 'mastodon/store';
import { fireEvent, render, screen } from 'mastodon/test_helpers';

import { InstallAppLink } from '../components/install_app_link';

const startInstall = vi.fn();

vi.mock('../use_install', () => ({
  useInstallMode: () => 'prompt',
  useStartInstall: () => startInstall,
}));

vi.mock('../install_prompt', () => ({
  canOfferInstall: () => true,
}));

const renderLink = (layout: 'mobile' | 'single-column' | 'multi-column') => {
  act(() => {
    store.dispatch(changeLayout({ layout }));
  });

  return render(
    <Provider store={store}>
      <InstallAppLink />
    </Provider>,
  );
};

describe('<InstallAppLink />', () => {
  beforeEach(() => {
    startInstall.mockReset();
  });

  it('offers the install on the mobile layout', () => {
    renderLink('mobile');

    fireEvent.click(screen.getByRole('button', { name: 'Install app' }));

    expect(startInstall).toHaveBeenCalledWith('prompt');
  });

  it.each(['single-column', 'multi-column'] as const)(
    'stays out of the PC %s layout',
    (layout) => {
      renderLink(layout);

      expect(screen.queryByRole('button')).toBeNull();
    },
  );
});
