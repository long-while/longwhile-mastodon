import { IntlProvider } from 'react-intl';

import { fireEvent, render, screen } from '@testing-library/react';

import type { MultiAccountEntry } from 'mastodon/types/multi_account';

import {
  AccountAvatarStrip,
  hasHiddenUnread,
  pickStripAccounts,
} from '../account_avatar_strip';
import { AccountSheet } from '../account_sheet';

const entry = (id: string, name: string): MultiAccountEntry => ({
  id,
  acct: `${name}_acct`,
  displayName: name,
  avatar: `https://example.test/${id}.png`,
  encryptedTokenRef: '',
  lastUsedAt: '',
});

const ME = entry('1', 'Me');
const ALICE = entry('2', 'Alice');
const BOB = entry('3', 'Bob');
const CARA = entry('4', 'Cara');

const noop = () => undefined;

const pick = (root: ParentNode, selector: string, index = 0): HTMLElement => {
  const found = root.querySelectorAll<HTMLElement>(selector)[index];

  if (!found) {
    throw new Error(`no element for ${selector}`);
  }

  return found;
};

const renderSheet = (
  overrides: Partial<Parameters<typeof AccountSheet>[0]> = {},
) => {
  const props = {
    accounts: [ME, ALICE, BOB],
    currentAccountId: '1',
    fallbackAvatar: '',
    unreadCounts: { '2': 3, '3': 120 },
    isAdding: false,
    isLoggingOutAll: false,
    switchingId: null,
    removingId: null,
    pendingRemoval: null,
    onClose: noop,
    onSelect: noop,
    onRequestRemove: noop,
    onCancelRemove: noop,
    onConfirmRemove: noop,
    onAdd: noop,
    onCancelAdd: noop,
    onLogOutAll: noop,
    ...overrides,
  };

  render(
    <IntlProvider locale='en'>
      <AccountSheet {...props} />
    </IntlProvider>,
  );

  return props;
};

describe('AccountSheet', () => {
  it('keeps the overlay class the drawer escape logic looks for', () => {
    renderSheet();

    const overlay = document.querySelector('.account-switcher__manage-overlay');
    expect(overlay).not.toBeNull();
    expect(overlay?.hasAttribute('data-swipe-ignore')).toBe(true);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('marks every row as ignored by the global swipe handler', () => {
    renderSheet();

    const items = document.querySelectorAll('.lw-account-sheet__item');
    expect(items).toHaveLength(3);
    items.forEach((item) => {
      expect(item.hasAttribute('data-swipe-ignore')).toBe(true);
    });
  });

  it('shows the current check and unread badges on the other rows', () => {
    renderSheet();

    expect(
      screen.getAllByRole('img', { name: 'Current account' }),
    ).toHaveLength(1);
    expect(
      screen.getByRole('img', { name: '3 unread notifications' }),
    ).toBeTruthy();
    expect(screen.getByText('99+')).toBeTruthy();
  });

  it('switches when another row is tapped but not the current one', () => {
    const props = { onSelect: vi.fn() };
    renderSheet(props);

    fireEvent.click(screen.getByText('Me'));
    expect(props.onSelect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Alice'));
    expect(props.onSelect).toHaveBeenCalledWith(ALICE);
  });

  it('does not switch while a switch is already running', () => {
    const props = { onSelect: vi.fn(), switchingId: '2' };
    renderSheet(props);

    fireEvent.click(screen.getByText('Bob'));
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it('edit mode shows a remove button per row and hides the add pill', () => {
    const props = { onRequestRemove: vi.fn() };
    renderSheet(props);

    expect(screen.getByText('Add an account')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(screen.queryByText('Add an account')).toBeNull();
    expect(screen.getByText('Log out of all accounts')).toBeTruthy();

    const removeButtons = document.querySelectorAll('.lw-account-sheet__minus');
    expect(removeButtons).toHaveLength(3);
    fireEvent.click(pick(document, '.lw-account-sheet__minus', 1));
    expect(props.onRequestRemove).toHaveBeenCalledWith(ALICE);

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('Add an account')).toBeTruthy();
  });

  it('puts the title left with a text edit button and a close button, no pencil', () => {
    const props = { onClose: vi.fn() };
    renderSheet(props);

    const header = pick(document, '.lw-account-sheet__header');
    expect(pick(header, '.lw-account-sheet__title').textContent).toBe(
      'Accounts',
    );

    const edit = screen.getByRole('button', { name: 'Edit' });
    expect(edit.textContent).toBe('Edit');
    expect(edit.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('.icon-account-sheet-edit')).toBeNull();

    fireEvent.click(edit);
    const done = screen.getByRole('button', { name: 'Done' });
    expect(done.textContent).toBe('Done');
    expect(done.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('has a grab handle and shared modal buttons in the footer', () => {
    renderSheet();

    expect(document.querySelector('.lw-account-sheet__grabber')).not.toBeNull();
    expect(
      screen
        .getByText('Add an account')
        .classList.contains('lw-modal__button--outline'),
    ).toBe(true);
    expect(
      screen
        .getByText('Log out of all accounts')
        .classList.contains('lw-modal__button--danger-text'),
    ).toBe(true);
  });

  it('moves the row by exactly the action width when swiped open', () => {
    renderSheet();

    const item = pick(document, '.lw-account-sheet__item', 1);
    const row = pick(item, '.lw-account-sheet__row');
    fireEvent.pointerDown(row, {
      clientX: 300,
      clientY: 10,
      pointerId: 1,
      pointerType: 'touch',
    });
    fireEvent.pointerMove(row, {
      clientX: 100,
      clientY: 12,
      pointerId: 1,
      pointerType: 'touch',
    });
    fireEvent.pointerUp(row, { pointerId: 1, pointerType: 'touch' });

    expect(item.style.getPropertyValue('--lw-swipe-x')).toBe('-88px');
  });

  it('the swipe-revealed logout button maps to the remove action', () => {
    const props = { onRequestRemove: vi.fn() };
    renderSheet(props);

    const item = pick(document, '.lw-account-sheet__item', 1);
    const logout = pick(item, '.lw-account-sheet__logout');

    expect(logout.getAttribute('aria-hidden')).toBe('true');
    expect(logout.tabIndex).toBe(-1);

    fireEvent.click(logout);
    expect(props.onRequestRemove).toHaveBeenCalledWith(ALICE);
  });

  it('fires the add, close and log-out-all handlers', () => {
    const props = { onAdd: vi.fn(), onClose: vi.fn(), onLogOutAll: vi.fn() };
    renderSheet(props);

    fireEvent.click(screen.getByText('Add an account'));
    fireEvent.click(screen.getByText('Log out of all accounts'));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(props.onAdd).toHaveBeenCalledTimes(1);
    expect(props.onLogOutAll).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('turns the add pill into a cancel button while adding', () => {
    const props = { isAdding: true, onCancelAdd: vi.fn() };
    renderSheet(props);

    expect(screen.queryByText('Add an account')).toBeNull();
    fireEvent.click(screen.getByText('Cancel'));
    expect(props.onCancelAdd).toHaveBeenCalledTimes(1);
  });

  it('asks for confirmation before removing, with focus on cancel', () => {
    const props = { pendingRemoval: BOB, onConfirmRemove: vi.fn() };
    renderSheet(props);

    const confirm = screen.getByRole('alertdialog');
    expect(document.activeElement?.textContent).toBe('Cancel');
    expect(confirm.contains(document.activeElement)).toBe(true);

    fireEvent.click(
      screen.getByText('Log out', {
        selector: '.account-switcher__confirm-button',
      }),
    );
    expect(props.onConfirmRemove).toHaveBeenCalledWith(BOB);
  });

  it('keeps Tab inside the confirmation while it is open', () => {
    renderSheet({ pendingRemoval: BOB });

    const confirm = screen.getByRole('alertdialog');
    const buttons = confirm.querySelectorAll<HTMLButtonElement>('button');
    buttons[buttons.length - 1]?.focus();

    fireEvent.keyDown(confirm, { key: 'Tab' });
    expect(document.activeElement).toBe(buttons[0]);
  });

  it('tapping another row while one is swiped open only closes it', () => {
    const props = { onSelect: vi.fn() };
    renderSheet(props);

    const aliceRow = pick(
      pick(document, '.lw-account-sheet__item', 1),
      '.lw-account-sheet__row',
    );
    fireEvent.pointerDown(aliceRow, {
      clientX: 300,
      clientY: 10,
      pointerId: 1,
      pointerType: 'touch',
    });
    fireEvent.pointerMove(aliceRow, {
      clientX: 180,
      clientY: 12,
      pointerId: 1,
      pointerType: 'touch',
    });
    fireEvent.pointerUp(aliceRow, { pointerId: 1, pointerType: 'touch' });

    const aliceLogout = pick(
      pick(document, '.lw-account-sheet__item', 1),
      '.lw-account-sheet__logout',
    );
    expect(aliceLogout.getAttribute('aria-hidden')).toBe('false');

    fireEvent.click(screen.getByText('Bob'));
    expect(props.onSelect).not.toHaveBeenCalled();
    expect(aliceLogout.getAttribute('aria-hidden')).toBe('true');

    fireEvent.click(screen.getByText('Bob'));
    expect(props.onSelect).toHaveBeenCalledWith(BOB);
  });

  it('keeps touches inside so pull-to-refresh on the window never starts', () => {
    const onWindowTouch = vi.fn();
    window.addEventListener('touchstart', onWindowTouch);
    renderSheet();

    fireEvent.touchStart(screen.getByText('Alice'), {
      touches: [{ clientX: 10, clientY: 10 }],
    });
    expect(onWindowTouch).not.toHaveBeenCalled();
    window.removeEventListener('touchstart', onWindowTouch);
  });

  it('never fills another account with the current account photo', () => {
    renderSheet({
      accounts: [ME, { ...ALICE, avatar: '' }],
      fallbackAvatar: 'https://example.test/me.png',
    });

    const images = Array.from(
      document.querySelectorAll<HTMLImageElement>(
        'img.lw-account-sheet__avatar',
      ),
    ).map((img) => img.getAttribute('src'));
    expect(images).toEqual(['https://example.test/1.png']);
  });
});

describe('AccountAvatarStrip', () => {
  it('shows at most two accounts in the given order, whatever arrives later', () => {
    const picked = pickStripAccounts([ALICE, BOB, CARA]);
    expect(picked.map((a) => a.id)).toEqual(['2', '3']);
  });

  it('flags unread notifications on accounts hidden behind the more button', () => {
    expect(hasHiddenUnread([ALICE, BOB, CARA], { '2': 4 })).toBe(false);
    expect(hasHiddenUnread([ALICE, BOB, CARA], { '4': 1 })).toBe(true);
  });

  it('caps the small badge at 9+ and marks the more button', () => {
    render(
      <IntlProvider locale='en'>
        <AccountAvatarStrip
          accounts={[ALICE, BOB, CARA]}
          unreadCounts={{ '2': 120, '4': 3 }}
          isBusy={false}
          onSwitch={noop}
          onOpenSheet={noop}
        />
      </IntlProvider>,
    );

    expect(screen.getByText('9+')).toBeTruthy();
    expect(
      screen.getByRole('img', { name: '120 unread notifications' }),
    ).toBeTruthy();
    expect(document.querySelector('.lw-account-strip__dot')).not.toBeNull();
    expect(
      screen.getByRole('button', {
        name: 'Switch account (another account has unread notifications)',
      }),
    ).toBeTruthy();
  });

  it('switches on tap and opens the sheet from the more button', () => {
    const onSwitch = vi.fn();
    const onOpenSheet = vi.fn();

    render(
      <IntlProvider locale='en'>
        <AccountAvatarStrip
          accounts={[ALICE]}
          unreadCounts={{ '2': 5 }}
          isBusy={false}
          onSwitch={onSwitch}
          onOpenSheet={onOpenSheet}
        />
      </IntlProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Alice' }));
    expect(onSwitch).toHaveBeenCalledWith('2');

    expect(
      screen.getByRole('img', { name: '5 unread notifications' }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Switch account' }));
    expect(onOpenSheet).toHaveBeenCalledTimes(1);
  });
});
