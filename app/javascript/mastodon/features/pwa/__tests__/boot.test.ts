import { apiRequest } from 'mastodon/api';

import { CLIENT_BUILD_TIMEOUT_MS, fetchServerBuild } from '../boot';

vi.mock('mastodon/api', () => ({
  apiRequest: vi.fn(() => Promise.resolve({ build: 'bbbb' })),
}));

describe('fetchServerBuild', () => {
  it('gives up after a while so a hung request cannot stop update checks for good', async () => {
    await expect(fetchServerBuild()).resolves.toBe('bbbb');

    expect(apiRequest).toHaveBeenCalledWith('GET', 'v1/client_build', {
      timeout: CLIENT_BUILD_TIMEOUT_MS,
    });
    expect(CLIENT_BUILD_TIMEOUT_MS).toBeLessThanOrEqual(10_000);
  });
});
