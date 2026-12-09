import BanIcon from '@/styles/bird-theme-svg/ban.svg?react';
import BookmarkEditIcon from '@/styles/bird-theme-svg/bookmark-edit.svg?react';
import BookmarkOffIcon from '@/styles/bird-theme-svg/bookmark-off.svg?react';
import CaptureIcon from '@/styles/bird-theme-svg/capture.svg?react';
import CopyIcon from '@/styles/bird-theme-svg/copy.svg?react';
import DoorExitIcon from '@/styles/bird-theme-svg/door-exit.svg?react';
import EditIcon from '@/styles/bird-theme-svg/edit.svg?react';
import ExternalLinkIcon from '@/styles/bird-theme-svg/external-link.svg?react';
import EyeOffIcon from '@/styles/bird-theme-svg/eye-off.svg?react';
import FilterIcon from '@/styles/bird-theme-svg/filter.svg?react';
import FlagIcon from '@/styles/bird-theme-svg/flag.svg?react';
import FolderOpenIcon from '@/styles/bird-theme-svg/folder-open.svg?react';
import FolderPlusIcon from '@/styles/bird-theme-svg/folder-plus.svg?react';
import FolderIcon from '@/styles/bird-theme-svg/folder.svg?react';
import LinkIcon from '@/styles/bird-theme-svg/link.svg?react';
import LogoutIcon from '@/styles/bird-theme-svg/logout.svg?react';
import MicrophoneOffIcon from '@/styles/bird-theme-svg/microphone-off.svg?react';
import MuteIcon from '@/styles/bird-theme-svg/mute.svg?react';
import PencilIcon from '@/styles/bird-theme-svg/pencil.svg?react';
import PinnedOffIcon from '@/styles/bird-theme-svg/pinned-off.svg?react';
import PinnedIcon from '@/styles/bird-theme-svg/pinned.svg?react';
import SpeakerphoneIcon from '@/styles/bird-theme-svg/speakerphone.svg?react';
import TablerBookmarkIcon from '@/styles/bird-theme-svg/tabler-bookmark.svg?react';
import TablerUserIcon from '@/styles/bird-theme-svg/tabler-user.svg?react';
import TrafficConeIcon from '@/styles/bird-theme-svg/traffic-cone.svg?react';
import TrashIcon from '@/styles/bird-theme-svg/trash.svg?react';
import UploadIcon from '@/styles/bird-theme-svg/upload.svg?react';
import UserEditIcon from '@/styles/bird-theme-svg/user-edit.svg?react';
import UserMinusIcon from '@/styles/bird-theme-svg/user-minus.svg?react';
import UserPlusIcon from '@/styles/bird-theme-svg/user-plus.svg?react';
import UsersIcon from '@/styles/bird-theme-svg/users.svg?react';
import type { MenuItemIcon } from 'mastodon/models/dropdown_menu';

export const MENU_ICONS = {
  copyLink: { id: 'menu-link', icon: LinkIcon },
  pin: { id: 'menu-pinned', icon: PinnedIcon },
  unpin: { id: 'menu-pinned-off', icon: PinnedOffIcon },
  mute: { id: 'menu-mute', icon: MuteIcon },
  block: { id: 'menu-ban', icon: BanIcon },
  report: { id: 'menu-flag', icon: FlagIcon },
  edit: { id: 'menu-pencil', icon: PencilIcon },
  delete: { id: 'menu-trash', icon: TrashIcon },
  redraft: { id: 'menu-edit', icon: EditIcon },
  moderation: { id: 'menu-traffic-cone', icon: TrafficConeIcon },
  announce: { id: 'menu-speakerphone', icon: SpeakerphoneIcon },
  unannounce: { id: 'menu-microphone-off', icon: MicrophoneOffIcon },
  bookmarkNote: { id: 'menu-bookmark-edit', icon: BookmarkEditIcon },
  capture: { id: 'menu-capture', icon: CaptureIcon },
  openOriginal: { id: 'menu-external-link', icon: ExternalLinkIcon },
  removeFromFolder: { id: 'menu-folder-open', icon: FolderOpenIcon },
  share: { id: 'menu-upload', icon: UploadIcon },
  editProfile: { id: 'menu-user-edit', icon: UserEditIcon },
  followRequests: { id: 'menu-user-plus', icon: UserPlusIcon },
  followCleanup: { id: 'menu-user-minus', icon: UserMinusIcon },
  mutedWords: { id: 'menu-filter', icon: FilterIcon },
  logout: { id: 'menu-logout', icon: LogoutIcon },
  copy: { id: 'menu-copy', icon: CopyIcon },
  bookmark: { id: 'menu-bookmark', icon: TablerBookmarkIcon },
  unbookmark: { id: 'menu-bookmark-off', icon: BookmarkOffIcon },
  addToFolder: { id: 'menu-folder-plus', icon: FolderPlusIcon },
  hideForMe: { id: 'menu-eye-off', icon: EyeOffIcon },
  viewProfile: { id: 'menu-user', icon: TablerUserIcon },
  members: { id: 'menu-users', icon: UsersIcon },
  folder: { id: 'menu-folder', icon: FolderIcon },
  leave: { id: 'menu-door-exit', icon: DoorExitIcon },
} satisfies Record<string, MenuItemIcon>;
