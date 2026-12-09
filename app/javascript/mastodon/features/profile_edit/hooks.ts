import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useIntl } from 'react-intl';

import { importFetchedAccount } from 'mastodon/actions/importer';
import { useKeyboardInset } from 'mastodon/features/messages/util/use_keyboard_inset';
import { useAppDispatch } from 'mastodon/store';

import { checkProfileImage, PROFILE_LIMITS } from './limits';
import type { ImageProblem } from './limits';
import { describeServerErrors } from './messages';
import {
  buildProfileForm,
  fetchCredentials,
  hasCustomImage,
  parseServerErrors,
  removeProfileImage,
  submitProfile,
  toProfileBase,
} from './profile_api';
import type {
  CredentialAccountJSON,
  CredentialsState,
  ProfileBase,
  ProfileDraftSnapshot,
  ProfileImageDraft,
  ProfileImageKind,
  ProfileText,
} from './types';

const NO_CHANGE: ProfileImageDraft = { file: null, removed: false };

export const useCredentials = () => {
  const [state, setState] = useState<CredentialsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    setState({ status: 'loading' });
    fetchCredentials(controller.signal)
      .then((account) => {
        setState({ status: 'ready', account });
        return account;
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });

    return () => {
      controller.abort();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry };
};

export const useObjectUrl = (file: File | null): string | null => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setUrl(null);
      return undefined;
    }

    const objectUrl = URL.createObjectURL(file);

    setUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  return url;
};

const textOf = (base: ProfileBase): ProfileText => ({
  displayName: base.displayName,
  note: base.note,
  fields: base.fields,
});

export const isTextChanged = (a: ProfileText, b: ProfileText): boolean =>
  a.displayName !== b.displayName ||
  a.note !== b.note ||
  a.fields.length !== b.fields.length ||
  a.fields.some((field, i) => {
    const other = b.fields.at(i);

    return field.name !== other?.name || field.value !== other.value;
  });

const isImageChanged = (draft: ProfileImageDraft): boolean =>
  draft.file !== null || draft.removed;

const imageLimit = (kind: ProfileImageKind) =>
  kind === 'avatar' ? PROFILE_LIMITS.avatarBytes : PROFILE_LIMITS.headerBytes;

export const useProfileDraft = (
  initial: ProfileBase,
  restore?: ProfileDraftSnapshot,
) => {
  const [base, setBase] = useState(initial);
  const [text, setText] = useState<ProfileText>(
    () => restore?.text ?? textOf(initial),
  );
  const [avatar, setAvatar] = useState(restore?.avatar ?? NO_CHANGE);
  const [header, setHeader] = useState(restore?.header ?? NO_CHANGE);

  const setField = useCallback(
    (index: number, key: 'name' | 'value', value: string) => {
      setText((prev) => ({
        ...prev,
        fields: prev.fields.map((field, i) =>
          i === index ? { ...field, [key]: value } : field,
        ),
      }));
    },
    [],
  );

  const setImage = useCallback(
    (kind: ProfileImageKind, draft: ProfileImageDraft) => {
      (kind === 'avatar' ? setAvatar : setHeader)(draft);
    },
    [],
  );

  const chooseImage = useCallback(
    (kind: ProfileImageKind, file: File): ImageProblem | null => {
      const problem = checkProfileImage(file, imageLimit(kind));

      if (!problem) setImage(kind, { file, removed: false });
      return problem;
    },
    [setImage],
  );

  const removeImage = useCallback(
    (kind: ProfileImageKind) => {
      const url = kind === 'avatar' ? base.avatarUrl : base.headerUrl;

      setImage(kind, { file: null, removed: hasCustomImage(url) });
    },
    [base, setImage],
  );

  const rebase = useCallback(
    (account: CredentialAccountJSON, unremoved: ProfileImageKind[]) => {
      const next = toProfileBase(account);

      setBase(next);
      setText(textOf(next));
      setAvatar({ file: null, removed: unremoved.includes('avatar') });
      setHeader({ file: null, removed: unremoved.includes('header') });
    },
    [],
  );

  const textChanged = isTextChanged(text, textOf(base));
  const dirty = textChanged || isImageChanged(avatar) || isImageChanged(header);

  return {
    base,
    text,
    avatar,
    header,
    dirty,
    textChanged,
    setDisplayName: (displayName: string) => {
      setText((prev) => ({ ...prev, displayName }));
    },
    setNote: (note: string) => {
      setText((prev) => ({ ...prev, note }));
    },
    setField,
    chooseImage,
    removeImage,
    rebase,
  };
};

type Draft = ReturnType<typeof useProfileDraft>;

const pendingRemovals = (draft: Draft): ProfileImageKind[] => {
  const kinds: ProfileImageKind[] = [];

  if (draft.avatar.removed) kinds.push('avatar');
  if (draft.header.removed) kinds.push('header');
  return kinds;
};

interface SaveProgress {
  latest: CredentialAccountJSON | null;
  removals: ProfileImageKind[];
}

type Dispatch = ReturnType<typeof useAppDispatch>;

const applyDraft = async (
  draft: Draft,
  progress: SaveProgress,
  dispatch: Dispatch,
) => {
  const needsPatch =
    draft.textChanged ||
    draft.avatar.file !== null ||
    draft.header.file !== null;

  if (needsPatch) {
    const form = buildProfileForm(draft.text, {
      avatar: draft.avatar.file,
      header: draft.header.file,
    });

    progress.latest = await submitProfile(form);
    dispatch(importFetchedAccount(progress.latest));
  }

  let next = progress.removals.at(0);

  while (next) {
    progress.latest = await removeProfileImage(next);
    progress.removals.shift();
    dispatch(importFetchedAccount(progress.latest));
    next = progress.removals.at(0);
  }
};

export const useProfileSave = (draft: Draft, onSaved: () => void) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const save = useCallback(async () => {
    const progress: SaveProgress = {
      latest: null,
      removals: pendingRemovals(draft),
    };

    setBusy(true);
    setErrors([]);

    try {
      await applyDraft(draft, progress, dispatch);
      if (mountedRef.current) onSaved();
    } catch (error) {
      if (!mountedRef.current) return;
      setErrors(describeServerErrors(intl, parseServerErrors(error)));
      if (progress.latest) draft.rebase(progress.latest, progress.removals);
      setBusy(false);
    }
  }, [draft, dispatch, intl, onSaved]);

  return { busy, errors, save, setErrors };
};

export const usePreview = (draft: ProfileImageDraft, baseUrl: string) => {
  const objectUrl = useObjectUrl(draft.file);

  return useMemo(() => {
    if (draft.file) return { src: objectUrl, hasImage: true };
    if (draft.removed) return { src: null, hasImage: false };
    return { src: baseUrl || null, hasImage: hasCustomImage(baseUrl) };
  }, [draft, objectUrl, baseUrl]);
};

export const useModalKeyboardInset = () => {
  const inset = useKeyboardInset();

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--lw-modal-keyboard-inset',
      `${inset}px`,
    );
  }, [inset]);

  useEffect(
    () => () => {
      document.documentElement.style.removeProperty(
        '--lw-modal-keyboard-inset',
      );
    },
    [],
  );
};
