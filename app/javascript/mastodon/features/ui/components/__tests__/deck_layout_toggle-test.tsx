import { IntlProvider } from 'react-intl';

import { Provider } from 'react-redux';

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

import { changeLayout } from 'mastodon/actions/app';
import { store } from 'mastodon/store';

const apiUpdateDeckLayout = vi.fn();

vi.mock('mastodon/api/web_layout', () => ({
  apiUpdateDeckLayout: (advanced: boolean): unknown =>
    apiUpdateDeckLayout(advanced),
}));

const initialState = vi.hoisted(() => ({ forceSingleColumn: true }));

vi.mock('mastodon/initial_state', async (importOriginal) => {
  const original = await importOriginal<object>();

  return {
    ...original,
    get forceSingleColumn() {
      return initialState.forceSingleColumn;
    },
  };
});

const { DeckLayoutToggle, DECK_HOME_PATH, SINGLE_COLUMN_HOME_PATH } =
  await import('../deck_layout_toggle');

const renderToggle = () =>
  render(
    <Provider store={store}>
      <IntlProvider locale='en'>
        <DeckLayoutToggle />
      </IntlProvider>
    </Provider>,
  );

describe('<DeckLayoutToggle />', () => {
  const originalLocation = window.location;
  const assign = vi.fn();

  beforeEach(() => {
    apiUpdateDeckLayout.mockReset();
    assign.mockReset();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { assign, pathname: '/home', href: 'http://localhost/home' },
    });
    act(() => {
      store.dispatch(changeLayout({ layout: 'single-column' }));
    });
  });

  afterEach(() => {
    initialState.forceSingleColumn = true;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('turns the deck on and reloads into the deck', async () => {
    apiUpdateDeckLayout.mockResolvedValue({ advanced_layout: true });
    renderToggle();

    fireEvent.click(screen.getByRole('button', { name: 'PC deck layout' }));

    expect(apiUpdateDeckLayout).toHaveBeenCalledWith(true);
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith(DECK_HOME_PATH);
    });
  });

  it('turns the deck off from inside the deck', async () => {
    initialState.forceSingleColumn = false;
    act(() => {
      store.dispatch(changeLayout({ layout: 'multi-column' }));
    });
    apiUpdateDeckLayout.mockResolvedValue({ advanced_layout: false });
    renderToggle();

    fireEvent.click(
      screen.getByRole('button', { name: 'Back to single column' }),
    );

    expect(apiUpdateDeckLayout).toHaveBeenCalledWith(false);
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith(SINGLE_COLUMN_HOME_PATH);
    });
  });

  it('stays put and lets the person try again when saving fails', async () => {
    apiUpdateDeckLayout.mockRejectedValue(new Error('network down'));
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    renderToggle();

    const button = screen.getByRole('button', { name: 'PC deck layout' });
    fireEvent.click(button);

    expect((button as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => {
      expect(consoleError).toHaveBeenCalled();
    });
    expect((button as HTMLButtonElement).disabled).toBe(false);
    expect(assign).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('ignores a second click while the first save is in flight', () => {
    apiUpdateDeckLayout.mockReturnValue(new Promise(() => undefined));
    renderToggle();

    const button = screen.getByRole('button', { name: 'PC deck layout' });
    fireEvent.click(button);
    fireEvent.click(button);

    expect(apiUpdateDeckLayout).toHaveBeenCalledTimes(1);
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it('is hidden on the mobile layout, where the deck cannot open', () => {
    act(() => {
      store.dispatch(changeLayout({ layout: 'mobile' }));
    });
    renderToggle();

    expect(screen.queryByRole('button')).toBeNull();
  });
});
