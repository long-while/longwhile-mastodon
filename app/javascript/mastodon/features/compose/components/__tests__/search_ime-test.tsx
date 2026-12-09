import { useLocation } from 'react-router-dom';

import { Provider } from 'react-redux';

import { store } from 'mastodon/store';
import { fireEvent, render, screen } from 'mastodon/test_helpers';

import { Search } from '../search';

const CurrentPath: React.FC = () => {
  const location = useLocation();
  return <output data-testid='path'>{location.pathname}</output>;
};

const renderSearch = () =>
  render(
    <Provider store={store}>
      <Search singleColumn initialValue='안녕하세' />
      <CurrentPath />
    </Provider>,
  );

const searchInput = () => screen.getByRole('textbox');

describe('<Search /> with a Korean IME', () => {
  it('ignores Enter while a syllable is still being composed', () => {
    renderSearch();

    fireEvent.keyDown(searchInput(), { key: 'Enter', isComposing: true });
    fireEvent.keyDown(searchInput(), { key: 'Enter', keyCode: 229 });

    expect(screen.getByTestId('path').textContent).toBe('/');
  });

  it('searches on Enter once composition has ended', () => {
    renderSearch();

    fireEvent.keyDown(searchInput(), { key: 'Enter', keyCode: 13 });

    expect(screen.getByTestId('path').textContent).toBe('/search');
  });

  it('asks the virtual keyboard for a search key', () => {
    renderSearch();

    expect(searchInput().getAttribute('enterkeyhint')).toBe('search');
  });
});
