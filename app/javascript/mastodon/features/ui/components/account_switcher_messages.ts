import { defineMessages } from 'react-intl';

export const messages = defineMessages({
  switchAccount: {
    id: 'account_switcher.switch_account',
    defaultMessage: 'Switch account',
  },
  addAccount: {
    id: 'account_switcher.add_account',
    defaultMessage: 'Add another account',
  },
  addingAccount: {
    id: 'account_switcher.adding_account',
    defaultMessage: 'Adding account...',
  },
  switchError: {
    id: 'account_switcher.switch_error',
    defaultMessage: 'Could not switch accounts. Please reload and try again.',
  },
  popupBlocked: {
    id: 'account_switcher.popup_blocked',
    defaultMessage:
      'The sign-in window was blocked. Allow popups in your browser and try again. (iPhone: Settings > Safari > turn off Block Pop-ups)',
  },
  popupLoading: {
    id: 'account_switcher.popup_loading',
    defaultMessage: 'Loading the login screen…',
  },
  manageAccounts: {
    id: 'account_switcher.manage_accounts',
    defaultMessage: 'Manage accounts',
  },
  manageTitle: {
    id: 'account_switcher.manage_title',
    defaultMessage: 'Account management',
  },
  manageAddExisting: {
    id: 'account_switcher.manage_add_existing',
    defaultMessage: 'Add an existing account',
  },
  manageEmpty: {
    id: 'account_switcher.manage_empty',
    defaultMessage: 'No additional accounts saved yet.',
  },
  manageSwitch: {
    id: 'account_switcher.manage_switch',
    defaultMessage: 'Switch',
  },
  manageDelete: {
    id: 'account_switcher.manage_delete',
    defaultMessage: 'Log out & remove',
  },
  manageDeleteConfirmTitle: {
    id: 'account_switcher.manage_delete_confirm_title',
    defaultMessage: 'Log out of {displayName}?',
  },
  manageDeleteConfirmDescription: {
    id: 'account_switcher.manage_delete_confirm_description',
    defaultMessage:
      'The saved sign-in for this account will be removed from this device. To switch to it again, add it again.',
  },
  manageClose: { id: 'lightbox.close', defaultMessage: 'Close' },
  manageDeleteCancel: {
    id: 'account_switcher.manage_delete_cancel',
    defaultMessage: 'Cancel',
  },
  manageDeleteConfirm: {
    id: 'account_switcher.manage_delete_confirm',
    defaultMessage: 'Log out',
  },
  manageRemoveSuccess: {
    id: 'account_switcher.manage_remove_success',
    defaultMessage: 'Logged out of the account on this device.',
  },
  manageRemoveFailure: {
    id: 'account_switcher.manage_remove_failure',
    defaultMessage: 'Could not log out of the account. Please try again.',
  },
  manageSignOutFailure: {
    id: 'account_switcher.manage_sign_out_failure',
    defaultMessage:
      'The account was removed on this device, but signing out did not finish. Please reload and sign out again.',
  },
  manageLogoutAll: {
    id: 'account_switcher.manage_logout_all',
    defaultMessage: 'Log out of all accounts',
  },
  manageLogoutAllError: {
    id: 'account_switcher.manage_logout_all_error',
    defaultMessage: 'Failed to log out of all accounts. Please try again.',
  },
  manageCancelAdd: {
    id: 'account_switcher.cancel_add',
    defaultMessage: 'Cancel',
  },
  sheetTitle: {
    id: 'account_switcher.sheet_title',
    defaultMessage: 'Accounts',
  },
  sheetEdit: {
    id: 'account_switcher.sheet_edit',
    defaultMessage: 'Edit',
  },
  sheetEditDone: {
    id: 'account_switcher.sheet_edit_done',
    defaultMessage: 'Done',
  },
  sheetAdd: {
    id: 'account_switcher.sheet_add',
    defaultMessage: 'Add an account',
  },
  sheetLogout: {
    id: 'account_switcher.sheet_logout',
    defaultMessage: 'Log out',
  },
  sheetCurrent: {
    id: 'account_switcher.current_account',
    defaultMessage: 'Current account',
  },
  unreadBadge: {
    id: 'account_switcher.unread_badge',
    defaultMessage:
      '{count, plural, one {# unread notification} other {# unread notifications}}',
  },
  stripMoreUnread: {
    id: 'account_switcher.strip_more_unread',
    defaultMessage: 'Switch account (another account has unread notifications)',
  },
  stripSwitchTo: {
    id: 'account_switcher.strip_switch_to',
    defaultMessage: 'Switch to {name}',
  },
});
