import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  FC,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

import { useIntl } from 'react-intl';

import CheckIcon from '@/images/tabler/check.svg?react';
import MinusIcon from '@/images/tabler/minus.svg?react';
import CloseIcon from '@/images/tabler/x.svg?react';
import { CircularProgress } from 'mastodon/components/circular_progress';
import { Icon } from 'mastodon/components/icon';
import { ModalButton } from 'mastodon/components/modal_shell';
import { formatUnreadCount } from 'mastodon/features/multi_account/unread_badges';
import type { UnreadCounts } from 'mastodon/features/multi_account/unread_badges';
import type { MultiAccountEntry } from 'mastodon/types/multi_account';

import { useSheetDragDismiss, useSwipeReveal } from './account_sheet_swipe';
import { messages } from './account_switcher_messages';

const accountLabel = (entry: MultiAccountEntry): string =>
  entry.displayName || entry.acct || entry.id;

interface UnreadBadgeProps {
  count: number;
  compact?: boolean;
}

export const UnreadBadge: FC<UnreadBadgeProps> = ({
  count,
  compact = false,
}) => {
  const intl = useIntl();

  if (count <= 0) {
    return null;
  }

  return (
    <span
      className={`lw-account-badge${compact ? ' lw-account-badge--compact' : ''}`}
      role='img'
      aria-label={intl.formatMessage(messages.unreadBadge, { count })}
    >
      {formatUnreadCount(count, compact ? 9 : 99)}
    </span>
  );
};

interface AccountRowProps {
  entry: MultiAccountEntry;
  isCurrent: boolean;
  isEditing: boolean;
  isBusy: boolean;
  isRemoving: boolean;
  isRevealed: boolean;
  isOtherRevealed: boolean;
  unreadCount: number;
  fallbackAvatar: string;
  onSelect: (entry: MultiAccountEntry) => void;
  onRequestRemove: (entry: MultiAccountEntry) => void;
  onRevealChange: (accountId: string, revealed: boolean) => void;
  onDismissReveal: () => void;
}

const AccountRow: FC<AccountRowProps> = ({
  entry,
  isCurrent,
  isEditing,
  isBusy,
  isRemoving,
  isRevealed,
  isOtherRevealed,
  unreadCount,
  fallbackAvatar,
  onSelect,
  onRequestRemove,
  onRevealChange,
  onDismissReveal,
}) => {
  const intl = useIntl();
  const swipeEnabled = !isEditing && !isBusy;
  const handleRevealChange = useCallback(
    (revealed: boolean) => {
      onRevealChange(entry.id, revealed);
    },
    [entry.id, onRevealChange],
  );
  const { rowRef, handlers, wasJustDragged } = useSwipeReveal({
    enabled: swipeEnabled,
    revealed: isRevealed && swipeEnabled,
    onRevealChange: handleRevealChange,
  });

  const handleSelect = useCallback(() => {
    if (wasJustDragged()) {
      return;
    }

    if (isRevealed) {
      handleRevealChange(false);
      return;
    }

    if (isOtherRevealed) {
      onDismissReveal();
      return;
    }

    if (isCurrent || isEditing || isBusy) {
      return;
    }

    onSelect(entry);
  }, [
    entry,
    handleRevealChange,
    isBusy,
    isCurrent,
    isEditing,
    isOtherRevealed,
    isRevealed,
    onDismissReveal,
    onSelect,
    wasJustDragged,
  ]);

  const handleLogout = useCallback(() => {
    handleRevealChange(false);
    onRequestRemove(entry);
  }, [entry, handleRevealChange, onRequestRemove]);

  const handleMinus = useCallback(() => {
    onRequestRemove(entry);
  }, [entry, onRequestRemove]);

  return (
    <li className='lw-account-sheet__item' data-swipe-ignore>
      <button
        type='button'
        className='lw-account-sheet__logout'
        onClick={handleLogout}
        disabled={isRemoving}
        tabIndex={isRevealed ? 0 : -1}
        aria-hidden={!isRevealed}
      >
        <span className='lw-account-sheet__logout-label'>
          {intl.formatMessage(messages.sheetLogout)}
        </span>
      </button>

      <div ref={rowRef} className='lw-account-sheet__row' {...handlers}>
        {isEditing && (
          <button
            type='button'
            className='lw-account-sheet__minus'
            onClick={handleMinus}
            disabled={isRemoving}
            aria-label={`${intl.formatMessage(messages.manageDelete)}: ${accountLabel(entry)}`}
          >
            <Icon id='account-sheet-minus' icon={MinusIcon} />
          </button>
        )}

        <button
          type='button'
          className='lw-account-sheet__select'
          onClick={handleSelect}
          aria-current={isCurrent ? 'true' : undefined}
          aria-disabled={isCurrent || isEditing || isBusy}
        >
          {entry.avatar || (isCurrent && fallbackAvatar) ? (
            <img
              src={entry.avatar || fallbackAvatar}
              alt=''
              className='lw-account-sheet__avatar'
              draggable={false}
            />
          ) : (
            <span className='lw-account-sheet__avatar' aria-hidden='true' />
          )}
          <span className='lw-account-sheet__info'>
            <span className='lw-account-sheet__name'>
              {accountLabel(entry)}
            </span>
            <span className='lw-account-sheet__handle'>
              @{entry.acct || entry.id}
            </span>
          </span>
          {isCurrent ? (
            <span
              className='lw-account-sheet__check'
              role='img'
              aria-label={intl.formatMessage(messages.sheetCurrent)}
            >
              <Icon id='account-sheet-check' icon={CheckIcon} />
            </span>
          ) : (
            <UnreadBadge count={unreadCount} />
          )}
        </button>
      </div>
    </li>
  );
};

const FOCUSABLE =
  'button:not([disabled]):not([tabindex="-1"]), a[href], input:not([disabled])';

const canTakeFocus = (element: Element | null): element is HTMLElement =>
  element instanceof HTMLElement &&
  element.isConnected &&
  element.getAttribute('aria-hidden') !== 'true' &&
  element.tabIndex !== -1;

const useDialogFocus = <T extends HTMLElement>(
  initialFocus?: () => HTMLElement | null,
  fallback?: () => HTMLElement | null,
) => {
  const dialogRef = useRef<T>(null);
  const initialRef = useRef(initialFocus);
  const fallbackRef = useRef(fallback);
  const [returnTo] = useState(() => document.activeElement);

  useEffect(() => {
    const target = initialRef.current?.() ?? dialogRef.current;
    target?.focus({ preventScroll: true });

    const fallbackFocus = fallbackRef.current;

    return () => {
      const back = canTakeFocus(returnTo) ? returnTo : fallbackFocus?.();
      back?.focus({ preventScroll: true });
    };
  }, [returnTo]);

  const trapTab = useCallback((event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab' || !dialogRef.current) {
      return;
    }

    const items = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
    ).filter((item) => item.getAttribute('aria-hidden') !== 'true');
    const first = items.at(0);
    const last = items.at(-1);

    if (!first || !last) {
      return;
    }

    const inside = dialogRef.current.contains(document.activeElement);

    if (event.shiftKey && (!inside || document.activeElement === first)) {
      event.preventDefault();
      last.focus();
    } else if (
      !event.shiftKey &&
      (!inside || document.activeElement === last)
    ) {
      event.preventDefault();
      first.focus();
    }
  }, []);

  return { dialogRef, trapTab };
};

const useContainTouches = (ref: { current: HTMLElement | null }) => {
  useEffect(() => {
    const element = ref.current;

    if (!element) {
      return undefined;
    }

    const stop = (event: TouchEvent) => {
      event.stopPropagation();
    };

    element.addEventListener('touchstart', stop, { passive: true });

    return () => {
      element.removeEventListener('touchstart', stop);
    };
  }, [ref]);
};

interface AccountSheetProps {
  accounts: readonly MultiAccountEntry[];
  currentAccountId: string;
  fallbackAvatar: string;
  unreadCounts: UnreadCounts;
  isAdding: boolean;
  isLoggingOutAll: boolean;
  switchingId: string | null;
  removingId: string | null;
  pendingRemoval: MultiAccountEntry | null;
  notice?: ReactNode;
  onClose: () => void;
  onSelect: (entry: MultiAccountEntry) => void;
  onRequestRemove: (entry: MultiAccountEntry) => void;
  onCancelRemove: () => void;
  onConfirmRemove: (entry: MultiAccountEntry) => void;
  onAdd: () => void;
  onCancelAdd: () => void;
  onLogOutAll: () => void;
}

export const AccountSheet: FC<AccountSheetProps> = (props) => {
  const { accounts, currentAccountId, notice, onClose } = props;
  const intl = useIntl();
  const overlayRef = useRef<HTMLDivElement>(null);
  const keepFocusInOverlay = useCallback(() => {
    const active = document.activeElement;

    return active instanceof HTMLElement && overlayRef.current?.contains(active)
      ? active
      : null;
  }, []);
  const { dialogRef: sheetRef, trapTab } =
    useDialogFocus<HTMLDivElement>(keepFocusInOverlay);
  const [isEditing, setIsEditing] = useState(false);
  const [revealedId, setRevealedId] = useState<string | null>(null);

  useContainTouches(overlayRef);
  const dragHandlers = useSheetDragDismiss(sheetRef, onClose);

  const dismissReveal = useCallback(() => {
    setRevealedId(null);
  }, []);

  const focusSheet = useCallback(() => sheetRef.current, [sheetRef]);

  const handleRevealChange = useCallback(
    (accountId: string, revealed: boolean) => {
      setRevealedId((previous) => {
        if (revealed) return accountId;
        return previous === accountId ? null : previous;
      });
    },
    [],
  );

  const toggleEditing = useCallback(() => {
    setRevealedId(null);
    setIsEditing((previous) => !previous);
  }, []);

  const handleOverlayClick = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) onClose();
    },
    [onClose],
  );

  return createPortal(
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      ref={overlayRef}
      className='account-switcher__manage-overlay lw-account-sheet-overlay'
      data-swipe-ignore
      onClick={handleOverlayClick}
    >
      <div
        ref={sheetRef}
        className='lw-account-sheet'
        role='dialog'
        aria-modal='true'
        aria-labelledby='account-switcher-manage-title'
        tabIndex={-1}
        onKeyDown={props.pendingRemoval ? undefined : trapTab}
      >
        <div className='lw-account-sheet__top' {...dragHandlers}>
          <div className='lw-account-sheet__grabber' aria-hidden='true' />
          <div className='lw-account-sheet__header'>
            <h2
              id='account-switcher-manage-title'
              className='lw-account-sheet__title'
            >
              {intl.formatMessage(messages.sheetTitle)}
            </h2>
            <ModalButton
              variant='text'
              className='lw-account-sheet__edit'
              onClick={toggleEditing}
              aria-pressed={isEditing}
            >
              {intl.formatMessage(
                isEditing ? messages.sheetEditDone : messages.sheetEdit,
              )}
            </ModalButton>
            <button
              type='button'
              className='lw-account-sheet__close'
              onClick={onClose}
              aria-label={intl.formatMessage(messages.manageClose)}
            >
              <Icon id='account-sheet-close' icon={CloseIcon} />
            </button>
          </div>
        </div>

        {notice}

        {accounts.length === 0 ? (
          <p className='lw-account-sheet__empty'>
            {intl.formatMessage(messages.manageEmpty)}
          </p>
        ) : (
          <ul className='lw-account-sheet__list'>
            {accounts.map((entry) => (
              <AccountRow
                key={entry.id}
                entry={entry}
                isCurrent={entry.id === currentAccountId}
                isEditing={isEditing}
                isBusy={props.switchingId !== null || props.isAdding}
                isRemoving={props.removingId === entry.id}
                isRevealed={revealedId === entry.id}
                isOtherRevealed={revealedId !== null && revealedId !== entry.id}
                unreadCount={props.unreadCounts[entry.id] ?? 0}
                fallbackAvatar={props.fallbackAvatar}
                onSelect={props.onSelect}
                onRequestRemove={props.onRequestRemove}
                onRevealChange={handleRevealChange}
                onDismissReveal={dismissReveal}
              />
            ))}
          </ul>
        )}

        <AccountSheetFooter {...props} isEditing={isEditing} />
      </div>

      {props.pendingRemoval && (
        <RemoveConfirm
          entry={props.pendingRemoval}
          isRemoving={props.removingId === props.pendingRemoval.id}
          onCancel={props.onCancelRemove}
          onConfirm={props.onConfirmRemove}
          returnFocus={focusSheet}
        />
      )}
    </div>,
    document.body,
  );
};

interface FooterProps {
  isEditing: boolean;
  isAdding: boolean;
  isLoggingOutAll: boolean;
  onAdd: () => void;
  onCancelAdd: () => void;
  onLogOutAll: () => void;
}

const AccountSheetFooter: FC<FooterProps> = ({
  isEditing,
  isAdding,
  isLoggingOutAll,
  onAdd,
  onCancelAdd,
  onLogOutAll,
}) => {
  const intl = useIntl();

  return (
    <div className='lw-account-sheet__footer'>
      {!isEditing &&
        (isAdding ? (
          <ModalButton
            variant='outline'
            className='lw-account-sheet__add'
            onClick={onCancelAdd}
          >
            <CircularProgress size={16} strokeWidth={3} />
            {intl.formatMessage(messages.manageCancelAdd)}
          </ModalButton>
        ) : (
          <ModalButton
            variant='outline'
            className='lw-account-sheet__add'
            onClick={onAdd}
            disabled={isLoggingOutAll}
          >
            {intl.formatMessage(messages.sheetAdd)}
          </ModalButton>
        ))}
      <ModalButton
        variant='danger-text'
        className='lw-account-sheet__logout-all'
        onClick={onLogOutAll}
        disabled={isAdding || isLoggingOutAll}
      >
        {isLoggingOutAll ? (
          <CircularProgress size={16} strokeWidth={3} />
        ) : (
          intl.formatMessage(messages.manageLogoutAll)
        )}
      </ModalButton>
    </div>
  );
};

interface RemoveConfirmProps {
  entry: MultiAccountEntry;
  isRemoving: boolean;
  onCancel: () => void;
  onConfirm: (entry: MultiAccountEntry) => void;
  returnFocus: () => HTMLElement | null;
}

const RemoveConfirm: FC<RemoveConfirmProps> = ({
  entry,
  isRemoving,
  onCancel,
  onConfirm,
  returnFocus,
}) => {
  const intl = useIntl();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const focusCancel = useCallback(() => cancelRef.current, []);
  const { dialogRef, trapTab } = useDialogFocus<HTMLDivElement>(
    focusCancel,
    returnFocus,
  );
  const handleConfirm = useCallback(() => {
    onConfirm(entry);
  }, [entry, onConfirm]);

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <div
      ref={dialogRef}
      className='account-switcher__confirm-overlay'
      role='alertdialog'
      aria-modal='true'
      aria-labelledby='account-switcher-confirm-title'
      aria-describedby='account-switcher-confirm-description'
      onKeyDown={trapTab}
    >
      <div className='account-switcher__confirm-modal'>
        <h3 id='account-switcher-confirm-title'>
          {intl.formatMessage(messages.manageDeleteConfirmTitle, {
            displayName: accountLabel(entry),
          })}
        </h3>
        <p id='account-switcher-confirm-description'>
          {intl.formatMessage(messages.manageDeleteConfirmDescription)}
        </p>
        <div className='account-switcher__confirm-actions'>
          <button
            ref={cancelRef}
            type='button'
            onClick={onCancel}
            className='account-switcher__confirm-button'
            disabled={isRemoving}
          >
            {intl.formatMessage(messages.manageDeleteCancel)}
          </button>
          <button
            type='button'
            onClick={handleConfirm}
            className='account-switcher__confirm-button account-switcher__confirm-button--danger'
            disabled={isRemoving}
          >
            {isRemoving ? (
              <CircularProgress size={14} strokeWidth={3} />
            ) : (
              intl.formatMessage(messages.manageDeleteConfirm)
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
