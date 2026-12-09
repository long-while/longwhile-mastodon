import PropTypes from 'prop-types';

import { defineMessages, injectIntl } from 'react-intl';

import classNames from 'classnames';
import { withRouter } from 'react-router-dom';

import ImmutablePropTypes from 'react-immutable-proptypes';
import ImmutablePureComponent from 'react-immutable-pure-component';
import { connect } from 'react-redux';

import BookmarkIcon from '@/material-icons/400-24px/bookmark-fill.svg?react';
import BookmarkBorderIcon from '@/material-icons/400-24px/bookmark.svg?react';
import MoreHorizIcon from '@/material-icons/400-24px/more_horiz.svg?react';
import RepeatIcon from '@/material-icons/400-24px/repeat.svg?react';
import ReplyIcon from '@/material-icons/400-24px/reply.svg?react';
import ReplyAllIcon from '@/material-icons/400-24px/reply_all.svg?react';
import StarIcon from '@/material-icons/400-24px/star-fill.svg?react';
import StarBorderIcon from '@/material-icons/400-24px/star.svg?react';
import ChevronLeftIcon from '@/styles/bird-theme-svg/chevron-left.svg?react';
import ChevronRightIcon from '@/styles/bird-theme-svg/chevron-right.svg?react';
import MessageCircleXIcon from '@/styles/bird-theme-svg/message-circle-x.svg?react';
import PencilFillIcon from '@/styles/bird-theme-svg/pencil-fill.svg?react';
import PencilIcon from '@/styles/bird-theme-svg/pencil.svg?react';
import RepeatActiveIcon from '@/svg-icons/repeat_active.svg?react';
import RepeatDisabledIcon from '@/svg-icons/repeat_disabled.svg?react';
import RepeatPrivateIcon from '@/svg-icons/repeat_private.svg?react';
import RepeatPrivateActiveIcon from '@/svg-icons/repeat_private_active.svg?react';
import { identityContextPropShape, withIdentity } from 'mastodon/identity_context';
import { PERMISSION_MANAGE_USERS, PERMISSION_MANAGE_FEDERATION, canAnnounceStatuses } from 'mastodon/permissions';
import { WithRouterPropTypes } from 'mastodon/utils/react_router';

import { toggleStatusAnnouncement } from 'mastodon/actions/announcements';
import { requestPendingMentionDismissal } from 'mastodon/actions/pending_mentions';
import { Dropdown } from 'mastodon/components/dropdown_menu';
import { ShareStatusButton } from 'mastodon/components/share_status_button';
import { MENU_ICONS } from 'mastodon/components/menu_icons';
import { BookmarkContext } from 'mastodon/features/bookmarked_statuses/bookmark_context';
import { AnnouncementNavContext } from 'mastodon/features/getting_started/announcement_nav_context';
import { PendingMentionsContext } from 'mastodon/features/pending-mentions/pending_mentions_context';
import { me } from '../initial_state';

import { IconButton } from './icon_button';

const messages = defineMessages({
  previous: { id: 'lightbox.previous', defaultMessage: 'Previous' },
  next: { id: 'lightbox.next', defaultMessage: 'Next' },
  delete: { id: 'status.delete', defaultMessage: 'Delete' },
  redraft: { id: 'status.redraft', defaultMessage: 'Delete & re-draft' },
  edit: { id: 'status.edit', defaultMessage: 'Edit' },
  mute: { id: 'account.mute', defaultMessage: 'Mute @{name}' },
  block: { id: 'account.block', defaultMessage: 'Block @{name}' },
  reply: { id: 'status.reply', defaultMessage: 'Reply' },
  more: { id: 'status.more', defaultMessage: 'More' },
  replyAll: { id: 'status.replyAll', defaultMessage: 'Reply to thread' },
  reblog: { id: 'status.reblog', defaultMessage: 'Boost' },
  reblog_private: { id: 'status.reblog_private', defaultMessage: 'Boost with original visibility' },
  cancel_reblog_private: { id: 'status.cancel_reblog_private', defaultMessage: 'Unboost' },
  cannot_reblog: { id: 'status.cannot_reblog', defaultMessage: 'This post cannot be boosted' },
  favourite: { id: 'status.favourite', defaultMessage: 'Favorite' },
  removeFavourite: { id: 'status.remove_favourite', defaultMessage: 'Remove from favorites' },
  bookmark: { id: 'status.bookmark', defaultMessage: 'Bookmark' },
  removeBookmark: { id: 'status.remove_bookmark', defaultMessage: 'Remove bookmark' },
  report: { id: 'status.report', defaultMessage: 'Report @{name}' },
  muteConversation: { id: 'status.mute_conversation', defaultMessage: 'Mute conversation' },
  unmuteConversation: { id: 'status.unmute_conversation', defaultMessage: 'Unmute conversation' },
  pin: { id: 'status.pin', defaultMessage: 'Pin on profile' },
  unpin: { id: 'status.unpin', defaultMessage: 'Unpin from profile' },
  dismissPendingMention: { id: 'status.dismiss_pending_mention', defaultMessage: 'Stop waiting' },
  announce: { id: 'status.announce', defaultMessage: 'Pin to announcements' },
  unannounce: { id: 'status.unannounce', defaultMessage: 'Remove from announcements' },
  addBookmarkNote: { id: 'bookmark_note.add', defaultMessage: 'Add note' },
  editBookmarkNote: { id: 'bookmark_note.edit', defaultMessage: 'Edit note' },
  removeFromBookmarkFolder: { id: 'bookmark_folders.remove_from_folder', defaultMessage: 'Remove from this folder' },
  admin_account: { id: 'status.admin_account', defaultMessage: 'Open moderation interface for @{name}' },
  admin_status: { id: 'status.admin_status', defaultMessage: 'Open this post in the moderation interface' },
  admin_domain: { id: 'status.admin_domain', defaultMessage: 'Open moderation interface for {domain}' },
  blockDomain: { id: 'account.block_domain', defaultMessage: 'Block domain {domain}' },
  unblockDomain: { id: 'account.unblock_domain', defaultMessage: 'Unblock domain {domain}' },
  unmute: { id: 'account.unmute', defaultMessage: 'Unmute @{name}' },
  unblock: { id: 'account.unblock', defaultMessage: 'Unblock @{name}' },
  openOriginalPage: { id: 'account.open_original_page', defaultMessage: 'Open original page' },
});

const mapStateToProps = (state, { status }) => ({
  relationship: state.getIn(['relationships', status.getIn(['account', 'id'])]),
});

const countOrNone = (count) => (count > 0 ? count : undefined);

class StatusActionBar extends ImmutablePureComponent {
  static contextType = BookmarkContext;

  static propTypes = {
    dispatch: PropTypes.func.isRequired,
    identity: identityContextPropShape,
    status: ImmutablePropTypes.map.isRequired,
    relationship: ImmutablePropTypes.record,
    onReply: PropTypes.func,
    onFavourite: PropTypes.func,
    onReblog: PropTypes.func,
    onDelete: PropTypes.func,
    onDirect: PropTypes.func,
    onMention: PropTypes.func,
    onMute: PropTypes.func,
    onUnmute: PropTypes.func,
    onBlock: PropTypes.func,
    onUnblock: PropTypes.func,
    onBlockDomain: PropTypes.func,
    onUnblockDomain: PropTypes.func,
    onReport: PropTypes.func,
    onMuteConversation: PropTypes.func,
    onPin: PropTypes.func,
    onBookmark: PropTypes.func,
    onFilter: PropTypes.func,
    onAddFilter: PropTypes.func,
    onInteractionModal: PropTypes.func,
    withDismiss: PropTypes.bool,
    scrollKey: PropTypes.string,
    intl: PropTypes.object.isRequired,
    ...WithRouterPropTypes,
  };

  // Avoid checking props that are functions (and whose equality will always
  // evaluate to false. See react-immutable-pure-component for usage.
  updateOnProps = [
    'status',
    'relationship',
    'withDismiss',
  ];

  handleReplyClick = () => {
    const { signedIn } = this.props.identity;

    if (signedIn) {
      this.props.onReply(this.props.status);
    } else {
      this.props.onInteractionModal('reply', this.props.status);
    }
  };

  handleFavouriteClick = () => {
    const { signedIn } = this.props.identity;

    if (signedIn) {
      this.props.onFavourite(this.props.status);
    } else {
      this.props.onInteractionModal('favourite', this.props.status);
    }
  };

  handleReblogClick = e => {
    const { signedIn } = this.props.identity;

    if (signedIn) {
      this.props.onReblog(this.props.status, e);
    } else {
      this.props.onInteractionModal('reblog', this.props.status);
    }
  };

  handleBookmarkClick = () => {
    this.props.onBookmark(this.props.status);
  };

  handleDeleteClick = () => {
    this.props.onDelete(this.props.status);
  };

  handleRedraftClick = () => {
    this.props.onDelete(this.props.status, true);
  };

  handleEditClick = () => {
    this.props.onEdit(this.props.status);
  };

  handlePinClick = () => {
    this.props.onPin(this.props.status);
  };

  handlePendingDismissClick = () => {
    this.props.dispatch(requestPendingMentionDismissal({ status: this.props.status }));
  };

  handleAnnounceClick = () => {
    this.props.dispatch(toggleStatusAnnouncement(this.props.status));
  };

  handleBookmarkNoteClick = () => {
    this.context?.onEditNote(this.props.status.get('id'));
  };

  handleRemoveFromBookmarkFolderClick = () => {
    this.context?.onRemoveFromFolder(this.props.status.get('id'));
  };

  handleMuteClick = () => {
    const { status, relationship, onMute, onUnmute } = this.props;
    const account = status.get('account');

    if (relationship && relationship.get('muting')) {
      onUnmute(account);
    } else {
      onMute(account);
    }
  };

  handleBlockClick = () => {
    const { status, relationship, onBlock, onUnblock } = this.props;
    const account = status.get('account');

    if (relationship && relationship.get('blocking')) {
      onUnblock(account);
    } else {
      onBlock(status);
    }
  };

  handleBlockDomain = () => {
    const { status, onBlockDomain } = this.props;
    const account = status.get('account');

    onBlockDomain(account);
  };

  handleUnblockDomain = () => {
    const { status, onUnblockDomain } = this.props;
    const account = status.get('account');

    onUnblockDomain(account.get('acct').split('@')[1]);
  };

  handleReport = () => {
    this.props.onReport(this.props.status);
  };

  handleConversationMuteClick = () => {
    this.props.onMuteConversation(this.props.status);
  };

  render () {
    const { status, relationship, intl, withDismiss, scrollKey } = this.props;
    const { signedIn, permissions } = this.props.identity;

    const publicStatus       = ['public', 'unlisted'].includes(status.get('visibility'));
    const pinnableStatus     = ['public', 'unlisted', 'private'].includes(status.get('visibility'));
    const mutingConversation = status.get('muted');
    const account            = status.get('account');
    const writtenByMe        = status.getIn(['account', 'id']) === me;
    const isRemote           = status.getIn(['account', 'username']) !== status.getIn(['account', 'acct']);

    let menu = [];

    if (publicStatus && isRemote) {
      menu.push({ text: intl.formatMessage(messages.openOriginalPage), href: status.get('url'), icon: MENU_ICONS.openOriginal });
    }

    if (signedIn) {
      menu.push(null);

      if (this.context) {
        const hasNote = !!this.context.details[status.get('id')]?.note;
        menu.push({ text: intl.formatMessage(hasNote ? messages.editBookmarkNote : messages.addBookmarkNote), action: this.handleBookmarkNoteClick, icon: MENU_ICONS.bookmarkNote });

        if (this.context.folderId) {
          menu.push({ text: intl.formatMessage(messages.removeFromBookmarkFolder), action: this.handleRemoveFromBookmarkFolderClick, icon: MENU_ICONS.removeFromFolder });
        }
      }

      if (writtenByMe && pinnableStatus) {
        menu.push({ text: intl.formatMessage(status.get('pinned') ? messages.unpin : messages.pin), action: this.handlePinClick, icon: status.get('pinned') ? MENU_ICONS.unpin : MENU_ICONS.pin });

        if (canAnnounceStatuses(permissions)) {
          menu.push({ text: intl.formatMessage(status.get('announced') ? messages.unannounce : messages.announce), action: this.handleAnnounceClick, icon: status.get('announced') ? MENU_ICONS.unannounce : MENU_ICONS.announce });
        }

        menu.push(null);
      }

      if (writtenByMe || withDismiss) {
        menu.push({ text: intl.formatMessage(mutingConversation ? messages.unmuteConversation : messages.muteConversation), action: this.handleConversationMuteClick, icon: MENU_ICONS.mute });
        menu.push(null);
      }

      if (writtenByMe) {
        menu.push({ text: intl.formatMessage(messages.edit), action: this.handleEditClick, icon: MENU_ICONS.edit });
        menu.push({ text: intl.formatMessage(messages.delete), action: this.handleDeleteClick, dangerous: true, icon: MENU_ICONS.delete });
        menu.push({ text: intl.formatMessage(messages.redraft), action: this.handleRedraftClick, dangerous: true, icon: MENU_ICONS.redraft });
      } else {
        if (relationship && relationship.get('muting')) {
          menu.push({ text: intl.formatMessage(messages.unmute, { name: account.get('username') }), action: this.handleMuteClick, icon: MENU_ICONS.mute });
        } else {
          menu.push({ text: intl.formatMessage(messages.mute, { name: account.get('username') }), action: this.handleMuteClick, icon: MENU_ICONS.mute });
        }

        if (relationship && relationship.get('blocking')) {
          menu.push({ text: intl.formatMessage(messages.unblock, { name: account.get('username') }), action: this.handleBlockClick, icon: MENU_ICONS.block });
        } else {
          menu.push({ text: intl.formatMessage(messages.block, { name: account.get('username') }), action: this.handleBlockClick, icon: MENU_ICONS.block });
        }

        menu.push(null);
        menu.push({ text: intl.formatMessage(messages.report, { name: account.get('username') }), action: this.handleReport, dangerous: true, icon: MENU_ICONS.report });

        if (account.get('acct') !== account.get('username')) {
          const domain = account.get('acct').split('@')[1];

          menu.push(null);

          if (relationship && relationship.get('domain_blocking')) {
            menu.push({ text: intl.formatMessage(messages.unblockDomain, { domain }), action: this.handleUnblockDomain, icon: MENU_ICONS.block });
          } else {
            menu.push({ text: intl.formatMessage(messages.blockDomain, { domain }), action: this.handleBlockDomain, icon: MENU_ICONS.block });
          }
        }

        if ((permissions & PERMISSION_MANAGE_USERS) === PERMISSION_MANAGE_USERS || (isRemote && (permissions & PERMISSION_MANAGE_FEDERATION) === PERMISSION_MANAGE_FEDERATION)) {
          menu.push(null);
          if ((permissions & PERMISSION_MANAGE_USERS) === PERMISSION_MANAGE_USERS) {
            menu.push({ text: intl.formatMessage(messages.admin_account, { name: account.get('username') }), href: `/admin/accounts/${status.getIn(['account', 'id'])}`, icon: MENU_ICONS.moderation });
            menu.push({ text: intl.formatMessage(messages.admin_status), href: `/admin/accounts/${status.getIn(['account', 'id'])}/statuses/${status.get('id')}`, icon: MENU_ICONS.moderation });
          }
          if (isRemote && (permissions & PERMISSION_MANAGE_FEDERATION) === PERMISSION_MANAGE_FEDERATION) {
            const domain = account.get('acct').split('@')[1];
            menu.push({ text: intl.formatMessage(messages.admin_domain, { domain: domain }), href: `/admin/instances/${domain}`, icon: MENU_ICONS.moderation });
          }
        }
      }
    }

    let replyIcon;
    let replyIconComponent;
    let replyTitle;

    if (status.get('in_reply_to_id', null) === null) {
      replyIcon = 'reply';
      replyIconComponent = ReplyIcon;
      replyTitle = intl.formatMessage(messages.reply);
    } else {
      replyIcon = 'reply-all';
      replyIconComponent = ReplyAllIcon;
      replyTitle = intl.formatMessage(messages.replyAll);
    }

    const reblogPrivate = status.get('visibility') === 'private';

    let reblogTitle, reblogIconComponent;

    if (status.get('reblogged')) {
      reblogTitle = intl.formatMessage(messages.cancel_reblog_private);
      reblogIconComponent = publicStatus ? RepeatActiveIcon : RepeatPrivateActiveIcon;
    } else if (publicStatus) {
      reblogTitle = intl.formatMessage(messages.reblog);
      reblogIconComponent = RepeatIcon;
    } else if (reblogPrivate) {
      reblogTitle = intl.formatMessage(messages.reblog_private);
      reblogIconComponent = RepeatPrivateIcon;
    } else {
      reblogTitle = intl.formatMessage(messages.cannot_reblog);
      reblogIconComponent = RepeatDisabledIcon;
    }


    const bookmarkTitle = intl.formatMessage(status.get('bookmarked') ? messages.removeBookmark : messages.bookmark);
    const favouriteTitle = intl.formatMessage(status.get('favourited') ? messages.removeFavourite : messages.favourite);
    const isReply = status.get('in_reply_to_account_id') === status.getIn(['account', 'id']);

    let bookmarkNoteButton = null;

    if (signedIn && this.context) {
      const hasNote = !!this.context.details[status.get('id')]?.note;

      bookmarkNoteButton = (
        <div className='status__action-bar__button-wrapper'>
          <IconButton className={classNames('status__action-bar__button', 'bookmark-note-icon', { 'bookmark-note-icon--filled': hasNote })} title={intl.formatMessage(hasNote ? messages.editBookmarkNote : messages.addBookmarkNote)} icon='pencil' iconComponent={hasNote ? PencilFillIcon : PencilIcon} onClick={this.handleBookmarkNoteClick} />
        </div>
      );
    }

    return (
      <div className='status__action-bar'>
        <div className='status__action-bar__button-wrapper'>
          <IconButton className='status__action-bar__button' title={replyTitle} icon={isReply ? 'reply' : replyIcon} iconComponent={isReply ? ReplyIcon : replyIconComponent} onClick={this.handleReplyClick} counter={countOrNone(status.get('replies_count'))} />
        </div>
        <div className='status__action-bar__button-wrapper'>
          <IconButton className={classNames('status__action-bar__button', { reblogPrivate })} disabled={!publicStatus && !reblogPrivate} active={status.get('reblogged')} title={reblogTitle} icon='retweet' iconComponent={reblogIconComponent} onClick={this.handleReblogClick} counter={countOrNone(status.get('reblogs_count'))} />
        </div>
        <div className='status__action-bar__button-wrapper'>
          <IconButton className='status__action-bar__button star-icon' animate active={status.get('favourited')} title={favouriteTitle} icon='star' iconComponent={status.get('favourited') ? StarIcon : StarBorderIcon} onClick={this.handleFavouriteClick} counter={countOrNone(status.get('favourites_count'))} />
        </div>
        <AnnouncementNavContext.Consumer>
          {(announcementNav) => announcementNav ? (
            <>
              <div className='status__action-bar__button-wrapper'>
                <IconButton className='status__action-bar__button announcement-nav-icon' disabled={announcementNav.disabled} title={intl.formatMessage(messages.previous)} icon='chevron-left' iconComponent={ChevronLeftIcon} onClick={announcementNav.onPrev} />
              </div>
              <div className='status__action-bar__button-wrapper'>
                <IconButton className='status__action-bar__button announcement-nav-icon' disabled={announcementNav.disabled} title={intl.formatMessage(messages.next)} icon='chevron-right' iconComponent={ChevronRightIcon} onClick={announcementNav.onNext} />
              </div>
            </>
          ) : (
            <>
              <div className='status__action-bar__button-wrapper'>
                <IconButton className='status__action-bar__button bookmark-icon' disabled={!signedIn} active={status.get('bookmarked')} title={bookmarkTitle} icon='bookmark' iconComponent={status.get('bookmarked') ? BookmarkIcon : BookmarkBorderIcon} onClick={this.handleBookmarkClick} />
              </div>
              {bookmarkNoteButton}
              <PendingMentionsContext.Consumer>
                {(inPendingMentions) => signedIn && inPendingMentions && (
                  <div className='status__action-bar__button-wrapper'>
                    <IconButton className='status__action-bar__button pending-dismiss-icon' title={intl.formatMessage(messages.dismissPendingMention)} icon='message-circle-x' iconComponent={MessageCircleXIcon} onClick={this.handlePendingDismissClick} />
                  </div>
                )}
              </PendingMentionsContext.Consumer>
              <div className='status__action-bar__button-wrapper status__action-bar__share'>
                <ShareStatusButton status={status} scrollKey={scrollKey} />
              </div>
              <div className='status__action-bar__button-wrapper status__action-bar__more'>
                <Dropdown
                  scrollKey={scrollKey}
                  status={status}
                  items={menu}
                  icon='ellipsis-h'
                  iconComponent={MoreHorizIcon}
                  direction='right'
                  title={intl.formatMessage(messages.more)}
                />
              </div>
            </>
          )}
        </AnnouncementNavContext.Consumer>
      </div>
    );
  }

}

export default withRouter(withIdentity(connect(mapStateToProps)(injectIntl(StatusActionBar))));
