import axios from 'axios';

import api from 'mastodon/api';

import { PROFILE_LIMITS } from './limits';
import type {
  CredentialAccountJSON,
  ProfileBase,
  ProfileFieldDraft,
  ProfileImageKind,
  ProfileText,
  ServerErrorItem,
  ServerErrors,
} from './types';

export const hasCustomImage = (url: string | null | undefined): boolean =>
  Boolean(url) && !/\/missing\.[a-z]+(\?|$)/.test(url ?? '');

export const padFields = (
  fields: readonly ProfileFieldDraft[],
): ProfileFieldDraft[] =>
  Array.from({ length: PROFILE_LIMITS.fieldCount }, (_, index) => ({
    name: fields[index]?.name ?? '',
    value: fields[index]?.value ?? '',
  }));

export const toProfileBase = (account: CredentialAccountJSON): ProfileBase => ({
  displayName: account.display_name,
  note: account.source.note,
  fields: padFields(account.source.fields),
  avatarUrl: account.avatar,
  headerUrl: account.header,
});

export const fetchCredentials = async (signal?: AbortSignal) => {
  const { data } = await api().get<CredentialAccountJSON>(
    '/api/v1/accounts/verify_credentials',
    { signal },
  );

  return data;
};

export const buildProfileForm = (
  text: ProfileText,
  files: { avatar: File | null; header: File | null },
): FormData => {
  const form = new FormData();

  form.append('display_name', text.displayName);
  form.append('note', text.note);

  padFields(text.fields).forEach((field, index) => {
    form.append(`fields_attributes[${index}][name]`, field.name);
    form.append(`fields_attributes[${index}][value]`, field.value);
  });

  if (files.avatar) form.append('avatar', files.avatar);
  if (files.header) form.append('header', files.header);

  return form;
};

export const submitProfile = async (form: FormData) => {
  const { data } = await api().patch<CredentialAccountJSON>(
    '/api/v1/accounts/update_credentials',
    form,
  );

  return data;
};

export const removeProfileImage = async (kind: ProfileImageKind) => {
  const { data } = await api().delete<CredentialAccountJSON>(
    `/api/v1/profile/${kind}`,
  );

  return data;
};

interface ValidationBody {
  error?: unknown;
  details?: Record<string, { error?: unknown; description?: unknown }[]>;
}

const collectItems = (body: unknown): ServerErrorItem[] => {
  if (typeof body !== 'object' || body === null) return [];

  const { details, error } = body as ValidationBody;
  const items: ServerErrorItem[] = [];

  Object.entries(details ?? {}).forEach(([attribute, errors]) => {
    errors.forEach(({ error: code, description }) => {
      if (typeof description === 'string' && description) {
        items.push({
          attribute,
          description,
          code: typeof code === 'string' ? code : undefined,
        });
      }
    });
  });

  if (
    items.length === 0 &&
    typeof error === 'string' &&
    /[가-힣]/.test(error)
  ) {
    items.push({ description: error });
  }

  return items;
};

export const parseServerErrors = (error: unknown): ServerErrors => {
  if (!axios.isAxiosError(error) || !error.response) {
    return { kind: 'network', items: [] };
  }

  if (error.response.status === 413) return { kind: 'too_large', items: [] };

  return { kind: 'server', items: collectItems(error.response.data) };
};
