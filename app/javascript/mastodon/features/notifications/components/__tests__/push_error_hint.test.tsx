import { fireEvent, render, screen } from 'mastodon/test_helpers';

import { PushErrorHint, resolvePushError } from '../push_error_hint';

describe('PushErrorHint', () => {
  it('renders nothing without an error', () => {
    const { container } = render(<PushErrorHint error={null} />);

    expect(container.innerHTML).toBe('');
  });

  it('offers a retry for a server error', () => {
    const onRetry = vi.fn();
    render(<PushErrorHint error='server' onRetry={onRetry} />);

    expect(screen.getByRole('alert').textContent).toContain(
      'Could not register push notifications',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('does not offer a retry when permission was denied', () => {
    render(<PushErrorHint error='denied' onRetry={vi.fn()} />);

    expect(screen.getByRole('alert').textContent).toContain(
      'permission was denied',
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('resolvePushError', () => {
  it('prefers the stored error', () => {
    expect(
      resolvePushError({
        storedError: 'server',
        pushSupported: false,
        browserPermission: 'denied',
      }),
    ).toBe('server');
  });

  it('reports a browser without push support', () => {
    expect(
      resolvePushError({
        storedError: null,
        pushSupported: false,
        browserPermission: 'default',
      }),
    ).toBe('unsupported');
  });

  it('reports denied permission', () => {
    expect(
      resolvePushError({
        storedError: null,
        pushSupported: true,
        browserPermission: 'denied',
      }),
    ).toBe('denied');
  });

  it('is quiet when everything is fine', () => {
    expect(
      resolvePushError({
        storedError: null,
        pushSupported: true,
        browserPermission: 'granted',
      }),
    ).toBeNull();
  });
});
