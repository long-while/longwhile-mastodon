import type { ApiAccountJSON } from 'mastodon/api_types/accounts';

export interface ProfileFieldDraft {
  name: string;
  value: string;
}

export interface ProfileBase {
  displayName: string;
  note: string;
  fields: ProfileFieldDraft[];
  avatarUrl: string;
  headerUrl: string;
}

export interface ProfileText {
  displayName: string;
  note: string;
  fields: ProfileFieldDraft[];
}

export type ProfileImageKind = 'avatar' | 'header';

export interface ProfileDraftSnapshot {
  text: ProfileText;
  avatar: ProfileImageDraft;
  header: ProfileImageDraft;
}

export interface ProfileImageDraft {
  file: File | null;
  removed: boolean;
}

export type CredentialAccountJSON = ApiAccountJSON & {
  source: {
    note: string;
    fields: { name: string; value: string }[];
  };
};

export type CredentialsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; account: CredentialAccountJSON };

export interface ServerErrorItem {
  attribute?: string;
  description: string;
  code?: string;
}

export interface ServerErrors {
  kind: 'network' | 'too_large' | 'server';
  items: ServerErrorItem[];
}
