import { renderHook } from '@testing-library/react';

import type * as InstallPrompt from '../install_prompt';
import { useStartInstallWithGuide } from '../use_install';

const dispatch = vi.fn();
const promptInstall =
  vi.fn<() => Promise<'accepted' | 'dismissed' | 'unavailable'>>();

vi.mock('mastodon/store', () => ({
  useAppDispatch: () => dispatch,
}));

vi.mock(
  '../install_prompt',
  async (importOriginal): Promise<typeof InstallPrompt> => {
    const actual = await importOriginal<typeof InstallPrompt>();

    return { ...actual, promptInstall: () => promptInstall() };
  },
);

const guideFor = (platform: string): unknown =>
  expect.objectContaining({
    payload: { modalType: 'INSTALL_GUIDE', modalProps: { platform } },
  });

beforeEach(() => {
  dispatch.mockClear();
  promptInstall.mockReset();
});

describe('useStartInstallWithGuide', () => {
  it('opens the iOS guide on iPhone', async () => {
    const { result } = renderHook(() => useStartInstallWithGuide());

    await result.current('ios');

    expect(dispatch).toHaveBeenCalledWith(guideFor('ios'));
  });

  it('uses the browser install prompt when Chrome offered one', async () => {
    promptInstall.mockResolvedValue('accepted');
    const { result } = renderHook(() => useStartInstallWithGuide());

    await result.current('prompt');

    expect(promptInstall).toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('falls back to the Android menu guide when no prompt is available', async () => {
    const { result } = renderHook(() => useStartInstallWithGuide());

    await result.current('unavailable');

    expect(dispatch).toHaveBeenCalledWith(guideFor('android'));
  });

  it('falls back to the guide when the stored prompt was already used', async () => {
    promptInstall.mockResolvedValue('unavailable');
    const { result } = renderHook(() => useStartInstallWithGuide());

    await result.current('prompt');

    expect(dispatch).toHaveBeenCalledWith(guideFor('android'));
  });
});
