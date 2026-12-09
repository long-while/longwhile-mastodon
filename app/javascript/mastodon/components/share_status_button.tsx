import { useCallback, useMemo } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import ShareIcon from '@/styles/bird-theme-svg/upload.svg?react';
import { showAlert } from 'mastodon/actions/alerts';
import { openModal } from 'mastodon/actions/modal';
import { Dropdown } from 'mastodon/components/dropdown_menu';
import { MENU_ICONS } from 'mastodon/components/menu_icons';
import type { ActionMenuItem } from 'mastodon/models/dropdown_menu';
import type { Status } from 'mastodon/models/status';
import { useAppDispatch } from 'mastodon/store';

const messages = defineMessages({
  share: { id: 'status.share', defaultMessage: 'Share' },
  copy: { id: 'status.copy', defaultMessage: 'Copy link to post' },
  copied: {
    id: 'copy_icon_button.copied',
    defaultMessage: 'Copied to clipboard',
  },
  copyFailed: {
    id: 'status.copy_failed',
    defaultMessage: 'Could not copy the link',
  },
  captureThread: {
    id: 'status.capture_thread',
    defaultMessage: 'Capture conversation',
  },
  sharePost: { id: 'status.share_post', defaultMessage: 'Share post' },
});

export const canUseNativeShare = (): boolean =>
  typeof navigator !== 'undefined' && typeof navigator.share === 'function';

interface Props {
  status: Status;
  scrollKey?: string;
}

export const ShareStatusButton: React.FC<Props> = ({ status, scrollKey }) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const statusId = status.get('id') as string;
  const url = status.get('url') as string;

  const handleCopy = useCallback(() => {
    navigator.clipboard
      .writeText(url)
      .then(() => dispatch(showAlert({ message: messages.copied })))
      .catch((error: unknown) => {
        console.warn('share: could not copy the post link', {
          statusId,
          error,
        });
        dispatch(showAlert({ message: messages.copyFailed }));
      });
  }, [dispatch, statusId, url]);

  const handleCapture = useCallback(() => {
    dispatch(
      openModal({ modalType: 'THREAD_CAPTURE', modalProps: { statusId } }),
    );
  }, [dispatch, statusId]);

  const handleNativeShare = useCallback(() => {
    navigator.share({ url }).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      console.warn('share: native share failed', { statusId, error });
    });
  }, [statusId, url]);

  const items = useMemo(() => {
    const list: ActionMenuItem[] = [
      {
        text: intl.formatMessage(messages.copy),
        action: handleCopy,
        icon: MENU_ICONS.copyLink,
      },
      {
        text: intl.formatMessage(messages.captureThread),
        action: handleCapture,
        icon: MENU_ICONS.capture,
      },
    ];

    if (canUseNativeShare()) {
      list.push({
        text: intl.formatMessage(messages.sharePost),
        action: handleNativeShare,
        icon: MENU_ICONS.share,
      });
    }

    return list;
  }, [intl, handleCopy, handleCapture, handleNativeShare]);

  return (
    <Dropdown
      scrollKey={scrollKey}
      items={items}
      icon='lw-share'
      iconComponent={ShareIcon}
      title={intl.formatMessage(messages.share)}
      forceDropdown
    />
  );
};
