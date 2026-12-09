import type { AppDispatch, RootState } from 'mastodon/store';

import { submitMarkersWhenHidden } from '../markers';

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
};

const fakeDispatch = (lastReadId: () => string | undefined) => {
  const sent: unknown[] = [];
  const getState = () =>
    ({
      notificationGroups: { lastReadId: lastReadId() },
      markers: { notifications: '0' },
    }) as unknown as RootState;
  const inner = ((action: unknown) => {
    sent.push(action);
  }) as unknown as AppDispatch;
  const dispatch = vi.fn((thunk: unknown) => {
    if (typeof thunk === 'function')
      (thunk as (d: AppDispatch, g: () => RootState) => void)(inner, getState);
  }) as unknown as AppDispatch & ReturnType<typeof vi.fn>;
  return { dispatch, sent };
};

describe('submitMarkersWhenHidden', () => {
  afterEach(() => {
    setVisibility('visible');
  });

  it('sends the read position as soon as the app is hidden', () => {
    const { dispatch, sent } = fakeDispatch(() => '10');
    const uninstall = submitMarkersWhenHidden(dispatch);

    setVisibility('hidden');

    expect(sent).toHaveLength(1);
    uninstall();
  });

  it('does not send the same position again on every tab switch', () => {
    let lastReadId = '10';
    const { dispatch, sent } = fakeDispatch(() => lastReadId);
    const uninstall = submitMarkersWhenHidden(dispatch);

    setVisibility('hidden');
    setVisibility('visible');
    setVisibility('hidden');
    expect(sent).toHaveLength(1);

    lastReadId = '11';
    setVisibility('visible');
    setVisibility('hidden');
    expect(sent).toHaveLength(2);
    uninstall();
  });

  it('does nothing when the app becomes visible again', () => {
    const dispatch = vi.fn();
    const uninstall = submitMarkersWhenHidden(dispatch);

    setVisibility('visible');

    expect(dispatch).not.toHaveBeenCalled();
    uninstall();
  });

  it('stops listening once uninstalled', () => {
    const dispatch = vi.fn();
    submitMarkersWhenHidden(dispatch)();

    setVisibility('hidden');

    expect(dispatch).not.toHaveBeenCalled();
  });
});
