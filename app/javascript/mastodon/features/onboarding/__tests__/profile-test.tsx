import { render } from 'mastodon/test_helpers';

import { Profile } from '../profile';

const account = vi.hoisted(() => ({
  current: {
    display_name: '',
    note: '',
    avatar: '/avatars/original/i_missing.png',
    header: '/headers/original/h_missing.png',
  },
}));

vi.mock('mastodon/initial_state', () => ({ me: '1' }));

vi.mock('mastodon/store', () => ({
  useAppDispatch: () => vi.fn(),
  useAppSelector: () => account.current,
}));

vi.mock('mastodon/components/column', () => ({
  Column: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

vi.mock('mastodon/components/column_header', () => ({
  ColumnHeader: () => null,
}));

const previewOf = (container: HTMLElement, selector: string) =>
  container.querySelector(`${selector} img`)?.getAttribute('src') ?? null;

describe('<Profile /> (onboarding)', () => {
  it('shows the default avatar and header instead of empty boxes', () => {
    const { container } = render(<Profile />);

    expect(previewOf(container, '.app-form__avatar-input')).toBe(
      '/avatars/original/i_missing.png',
    );
    expect(previewOf(container, '.app-form__header-input')).toBe(
      '/headers/original/h_missing.png',
    );
  });

  it('shows the uploaded avatar and header of the account', () => {
    account.current = {
      ...account.current,
      avatar: '/system/avatars/me.png',
      header: '/system/headers/me.png',
    };

    const { container } = render(<Profile />);

    expect(previewOf(container, '.app-form__avatar-input')).toBe(
      '/system/avatars/me.png',
    );
    expect(previewOf(container, '.app-form__header-input')).toBe(
      '/system/headers/me.png',
    );
  });
});
