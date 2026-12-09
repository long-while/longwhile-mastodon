import { IntlProvider } from 'react-intl';

import { Provider } from 'react-redux';

import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';

import {
  apiApplyFollowCleanup,
  apiGetFollowCleanup,
} from 'mastodon/api/follow_cleanup';
import type { ApiAccountJSON } from 'mastodon/api_types/accounts';
import { store } from 'mastodon/store';

import { FollowCleanupActionBar } from '../components/action_bar';
import { FollowCleanupTabs } from '../components/tabs';
import { FOLLOW_CLEANUP_BATCH_SIZE } from '../logic';
import { useFollowCleanup } from '../use_follow_cleanup';

vi.mock('mastodon/api/follow_cleanup');

const wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Provider store={store}>
    <IntlProvider locale='en'>{children}</IntlProvider>
  </Provider>
);

const apiAccount = (id: string): ApiAccountJSON =>
  ({
    id,
    acct: `user${id}`,
    username: `user${id}`,
    display_name: `User ${id}`,
    note: '',
    url: `https://example.com/@user${id}`,
    uri: `https://example.com/users/user${id}`,
    avatar: '',
    avatar_static: '',
    header: '',
    header_static: '',
    emojis: [],
    fields: [],
    roles: [],
    locked: false,
    bot: false,
    group: false,
    discoverable: true,
    indexable: false,
    created_at: '2026-01-01T00:00:00.000Z',
    last_status_at: null,
    followers_count: 0,
    following_count: 0,
    statuses_count: 0,
    hide_collections: false,
  }) as unknown as ApiAccountJSON;

const counts = { mutual: 3, followers_only: 1, following_only: 0 };

describe('FollowCleanupTabs', () => {
  it('shows the counts and reports the chosen tab', () => {
    const onSelect = vi.fn();

    render(
      <FollowCleanupTabs filter='mutual' counts={counts} onSelect={onSelect} />,
      { wrapper },
    );

    const mutual = screen.getByRole('tab', { name: /Mutual\s*3/ });
    expect(mutual.getAttribute('aria-selected')).toBe('true');

    fireEvent.click(screen.getByRole('tab', { name: /Followers only\s*1/ }));
    expect(onSelect).toHaveBeenCalledWith('followers_only');
  });
});

describe('FollowCleanupActionBar', () => {
  it('stays hidden until something is selected', () => {
    const { container } = render(
      <FollowCleanupActionBar
        selectedCount={0}
        operations={['unfollow']}
        busy={false}
        onAction={vi.fn()}
      />,
      { wrapper },
    );

    expect(container.innerHTML).toBe('');
  });

  it('shows the count and the actions of the tab', () => {
    const onAction = vi.fn();

    render(
      <FollowCleanupActionBar
        selectedCount={2}
        operations={['unfollow', 'sever']}
        busy={false}
        onAction={onAction}
      />,
      { wrapper },
    );

    expect(screen.getByText('2 selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sever' }));
    expect(onAction).toHaveBeenCalledWith('sever');
  });

  it('locks the actions while a cleanup is running', () => {
    render(
      <FollowCleanupActionBar
        selectedCount={1}
        operations={['remove_follower']}
        busy
        onAction={vi.fn()}
      />,
      { wrapper },
    );

    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Remove from followers',
      }).disabled,
    ).toBe(true);
  });
});

describe('useFollowCleanup', () => {
  beforeEach(() => {
    vi.mocked(apiGetFollowCleanup).mockReset();
    vi.mocked(apiApplyFollowCleanup).mockReset();
  });

  it('loads a list and removes the rows that were cleaned up or already gone', async () => {
    vi.mocked(apiGetFollowCleanup).mockResolvedValue({
      filter: 'mutual',
      counts,
      truncated: false,
      accounts: ['1', '2', '3'].map(apiAccount),
    });
    vi.mocked(apiApplyFollowCleanup).mockResolvedValue({
      operation: 'unfollow',
      succeeded: 1,
      skipped: 1,
      failed: 1,
      succeeded_ids: ['1'],
      skipped_ids: ['2'],
      failed_ids: ['3'],
      counts: { mutual: 1, followers_only: 2, following_only: 0 },
    });

    const { result } = renderHook(() => useFollowCleanup('mutual'), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.loadState).toBe('loaded');
    });
    expect(result.current.accounts.map(({ id }) => id)).toEqual([
      '1',
      '2',
      '3',
    ]);

    await act(async () => {
      const outcome = await result.current.apply('unfollow', ['1', '2', '3']);
      expect(outcome.failedIds).toEqual(['3']);
    });

    expect(result.current.accounts.map(({ id }) => id)).toEqual(['3']);
    expect(result.current.counts.followers_only).toBe(2);
    expect(result.current.busy).toBe(false);
  });

  it('sends large selections in batches and keeps going after a failed batch', async () => {
    const ids = Array.from({ length: FOLLOW_CLEANUP_BATCH_SIZE + 1 }, (_, i) =>
      String(i + 1),
    );

    vi.mocked(apiGetFollowCleanup).mockResolvedValue({
      filter: 'following_only',
      counts: { ...counts, following_only: ids.length },
      truncated: false,
      accounts: ids.map(apiAccount),
    });
    vi.mocked(apiApplyFollowCleanup)
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementationOnce((operation, chunk) =>
        Promise.resolve({
          operation,
          succeeded: chunk.length,
          skipped: 0,
          failed: 0,
          succeeded_ids: chunk,
          skipped_ids: [],
          failed_ids: [],
          counts: { ...counts, following_only: FOLLOW_CLEANUP_BATCH_SIZE },
        }),
      );

    const { result } = renderHook(() => useFollowCleanup('following_only'), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.loadState).toBe('loaded');
    });

    await act(async () => {
      const outcome = await result.current.apply('unfollow', ids);
      expect(outcome.failedIds).toHaveLength(FOLLOW_CLEANUP_BATCH_SIZE);
      expect(outcome.succeededIds).toEqual([ids[ids.length - 1]]);
    });

    expect(apiApplyFollowCleanup).toHaveBeenCalledTimes(2);
    expect(result.current.accounts).toHaveLength(FOLLOW_CLEANUP_BATCH_SIZE);
  });

  it('marks the list as failed when it cannot be loaded', async () => {
    vi.mocked(apiGetFollowCleanup).mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => useFollowCleanup('mutual'), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.loadState).toBe('error');
    });
  });
});
