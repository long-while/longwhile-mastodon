import type { List as ImmutableList, Map as ImmutableMap } from 'immutable';

import type { RootState } from 'mastodon/store';

export type CaptureSourceState = Pick<
  RootState,
  'statuses' | 'accounts' | 'polls'
>;

export interface CaptureAccount {
  id: string;
  url: string;
  username: string;
  acct: string;
  displayNameHtml: string;
  avatarUrl: string;
}

export type CaptureMediaKind = 'image' | 'video' | 'audio' | 'unknown';

export interface CaptureMedia {
  kind: CaptureMediaKind;
  previewUrl: string | null;
  aspect: number | null;
  description: string;
}

export interface CapturePollOption {
  titleHtml: string;
  votes: number;
}

export interface CapturePost {
  id: string;
  inReplyToId: string | null;
  account: CaptureAccount;
  contentHtml: string;
  spoilerHtml: string;
  contentHidden: boolean;
  sensitive: boolean;
  createdAt: string;
  visibility: string;
  mentions: { id: string; url: string; acct: string }[];
  media: CaptureMedia[];
  poll: { options: CapturePollOption[]; total: number } | null;
}

type AnyMap = ImmutableMap<string, unknown>;

const str = (map: AnyMap | undefined, key: string): string => {
  const value = map?.get(key);
  return typeof value === 'string' ? value : '';
};

const listOf = (map: AnyMap, key: string): AnyMap[] =>
  (map.get(key) as ImmutableList<AnyMap> | undefined)?.toArray() ?? [];

const mediaKind = (type: string): CaptureMediaKind => {
  if (type === 'image') return 'image';
  if (type === 'video' || type === 'gifv') return 'video';
  if (type === 'audio') return 'audio';
  return 'unknown';
};

const mediaAspect = (attachment: AnyMap): number | null => {
  const meta = attachment.get('meta') as AnyMap | undefined;
  const size = (meta?.get('small') ?? meta?.get('original')) as
    | AnyMap
    | undefined;
  const width = Number(size?.get('width'));
  const height = Number(size?.get('height'));

  return width > 0 && height > 0 ? width / height : null;
};

const toMedia = (attachment: AnyMap): CaptureMedia => ({
  kind: mediaKind(str(attachment, 'type')),
  previewUrl: str(attachment, 'preview_url') || null,
  aspect: mediaAspect(attachment),
  description: str(attachment, 'description'),
});

const toAccount = (
  account: AnyMap | undefined,
  id: string,
): CaptureAccount => ({
  id,
  url: str(account, 'url'),
  username: str(account, 'username'),
  acct: str(account, 'acct'),
  displayNameHtml:
    str(account, 'display_name_html') || str(account, 'username'),
  avatarUrl: str(account, 'avatar_static') || str(account, 'avatar'),
});

const toPoll = (
  state: CaptureSourceState,
  pollId: unknown,
): CapturePost['poll'] => {
  if (typeof pollId !== 'string') return null;

  const poll = state.polls[pollId];
  if (!poll) return null;

  return {
    options: poll.options.map((option) => ({
      titleHtml: option.titleHtml,
      votes: option.votes_count,
    })),
    total: poll.votes_count,
  };
};

export const toCapturePost = (
  state: CaptureSourceState,
  id: string,
): CapturePost | null => {
  const status = state.statuses.get(id) as AnyMap | undefined;
  if (!status) return null;

  const accountId = str(status, 'account');
  const account = state.accounts.get(accountId) as unknown as
    | AnyMap
    | undefined;
  const mentions = listOf(status, 'mentions');
  const media = listOf(status, 'media_attachments');

  return {
    id,
    inReplyToId: str(status, 'in_reply_to_id') || null,
    account: toAccount(account, accountId),
    contentHtml: str(status, 'contentHtml'),
    spoilerHtml: str(status, 'spoiler_text') ? str(status, 'spoilerHtml') : '',
    contentHidden:
      status.get('hidden') === true && str(status, 'spoiler_text') !== '',
    sensitive: status.get('sensitive') === true,
    createdAt: str(status, 'created_at'),
    visibility: str(status, 'visibility'),
    mentions: mentions.map((mention) => ({
      id: str(mention, 'id'),
      url: str(mention, 'url'),
      acct: str(mention, 'acct'),
    })),
    media: media.map(toMedia),
    poll: toPoll(state, status.get('poll')),
  };
};

export const toCapturePosts = (
  state: CaptureSourceState,
  ids: readonly string[],
): CapturePost[] =>
  ids
    .map((id) => toCapturePost(state, id))
    .filter((post): post is CapturePost => post !== null);

export const includesPrivateMessage = (posts: readonly CapturePost[]) =>
  posts.some(
    (post) => post.visibility === 'direct' || post.visibility === 'limited',
  );
