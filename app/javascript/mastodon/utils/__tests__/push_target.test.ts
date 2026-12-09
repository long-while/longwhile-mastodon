import { afterEach, describe, expect, it, vi } from 'vitest';

import type { MultiAccountEntry } from '../../types/multi_account';
import {
  openTargetInOtherAccount,
  stashPendingPushTarget,
  takePendingPushPath,
  takePushTargetFromLocation,
} from '../push_target';

const entry = (id: string): MultiAccountEntry => ({
  id,
  acct: `user${id}`,
  displayName: `User ${id}`,
  avatar: '',
  encryptedTokenRef: '',
  lastUsedAt: '2026-12-09T00:00:00.000Z',
});

afterEach(() => {
  window.sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('takePushTargetFromLocation', () => {
  it('strips the account from the address and returns the target', () => {
    const replace = vi.fn();

    const target = takePushTargetFromLocation(
      { pathname: '/@bob/5', search: '?a=1&ma_for=7', hash: '#x' },
      replace,
    );

    expect(target).toEqual({ accountId: '7', path: '/@bob/5?a=1#x' });
    expect(replace).toHaveBeenCalledWith('/@bob/5?a=1#x');
  });

  it('does nothing without the parameter', () => {
    const replace = vi.fn();

    expect(
      takePushTargetFromLocation(
        { pathname: '/home', search: '', hash: '' },
        replace,
      ),
    ).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it('drops a non-numeric account but still cleans the address', () => {
    const replace = vi.fn();

    expect(
      takePushTargetFromLocation(
        { pathname: '/home', search: '?ma_for=evil', hash: '' },
        replace,
      ),
    ).toBeNull();
    expect(replace).toHaveBeenCalledWith('/home');
  });
});

describe('the path carried across the account switch', () => {
  it('is returned only to the account it was meant for', () => {
    stashPendingPushTarget({ accountId: '7', path: '/messages/3' });
    expect(takePendingPushPath('7')).toBe('/messages/3');

    stashPendingPushTarget({ accountId: '7', path: '/messages/3' });
    expect(takePendingPushPath('8')).toBeNull();
    expect(takePendingPushPath('7')).toBeNull();
  });

  it('refuses paths that leave the app', () => {
    stashPendingPushTarget({ accountId: '7', path: '//evil.test/x' });

    expect(takePendingPushPath('7')).toBeNull();
  });
});

describe('openTargetInOtherAccount', () => {
  const deps = (stored: Record<string, MultiAccountEntry>) => ({
    loadStored: vi.fn(() => Promise.resolve(stored)),
    register: vi.fn(),
    switchTo: vi.fn(() => Promise.resolve(null)),
    goHome: vi.fn(),
  });

  it('switches to a stored account and remembers where to go', async () => {
    const d = deps({ '7': entry('7') });

    await openTargetInOtherAccount({ accountId: '7', path: '/@bob/5' }, d);

    expect(d.register).toHaveBeenCalledWith(entry('7'));
    expect(d.switchTo).toHaveBeenCalledWith('7');
    expect(d.goHome).not.toHaveBeenCalled();
    expect(takePendingPushPath('7')).toBe('/@bob/5');
  });

  it('goes home when the account is not stored on this device', async () => {
    const d = deps({});

    await openTargetInOtherAccount({ accountId: '7', path: '/@bob/5' }, d);

    expect(d.switchTo).not.toHaveBeenCalled();
    expect(d.goHome).toHaveBeenCalled();
  });

  it('goes home and forgets the path when the switch is refused', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const d = deps({ '7': entry('7') });
    d.switchTo.mockRejectedValue(new Error('not linked'));

    await openTargetInOtherAccount({ accountId: '7', path: '/@bob/5' }, d);

    expect(d.goHome).toHaveBeenCalled();
    expect(takePendingPushPath('7')).toBeNull();
  });
});
