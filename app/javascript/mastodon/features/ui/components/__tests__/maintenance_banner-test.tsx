import { act, fireEvent, screen } from '@testing-library/react';

import { render } from 'mastodon/test_helpers';
import {
  markServerUnavailable,
  resetServerAvailabilityForTests,
} from 'mastodon/utils/server_availability';

import { MaintenanceBanner } from '../maintenance_banner';

describe('MaintenanceBanner', () => {
  afterEach(() => {
    resetServerAvailabilityForTests();
    vi.unstubAllGlobals();
  });

  it('renders nothing while the server is fine', () => {
    render(<MaintenanceBanner />);

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('appears when the server goes away and hides after a successful retry', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true })),
    );
    render(<MaintenanceBanner />);

    act(() => {
      markServerUnavailable();
    });
    expect(screen.getByRole('status').textContent).toMatch(/maintenance/);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      await Promise.resolve();
    });

    expect(screen.queryByRole('status')).toBeNull();
  });

  it('is a single short line with a retry button', () => {
    render(<MaintenanceBanner />);

    act(() => {
      markServerUnavailable();
      markServerUnavailable();
    });

    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status').textContent).toBe(
      'The server is under maintenanceRetry',
    );
    expect(screen.getByRole('status').className).toBe('lw-maintenance-banner');
  });

  it('disables the retry button while probing and keeps the notice when still down', async () => {
    let resolveFetch: (value: { ok: boolean }) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<{ ok: boolean }>((resolve) => {
            resolveFetch = resolve;
          }),
      ),
    );
    render(<MaintenanceBanner />);

    act(() => {
      markServerUnavailable();
    });
    const button = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Retry',
    });

    act(() => {
      fireEvent.click(button);
    });
    expect(button.disabled).toBe(true);

    await act(async () => {
      resolveFetch({ ok: false });
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByRole('status')).toBeTruthy();
    expect(button.disabled).toBe(false);
  });
});
