import {
  forwardRef,
  useCallback,
  useId,
  useImperativeHandle,
  useRef,
} from 'react';

import { FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';
import { useHistory } from 'react-router-dom';

import {
  ModalButton,
  ModalFooter,
  ModalShell,
} from 'mastodon/components/modal_shell';
import { outerPathFor } from 'mastodon/features/settings_frame/paths';
import { layoutFromWindow } from 'mastodon/is_mobile';

import { CountedField } from './counted_field';
import {
  useCredentials,
  useModalKeyboardInset,
  usePreview,
  useProfileDraft,
  useProfileSave,
} from './hooks';
import { ProfileImagePicker } from './image_picker';
import { PROFILE_LIMITS } from './limits';
import { describeImageProblem, messages } from './messages';
import { toProfileBase } from './profile_api';
import type {
  CredentialAccountJSON,
  ProfileDraftSnapshot,
  ProfileImageKind,
} from './types';

export interface ProfileEditModalRef {
  getCloseConfirmationMessage: () => null | {
    message: string;
    confirm: string;
    props: { restoreDraft: ProfileDraftSnapshot };
  };
}

interface FormStatus {
  dirty: boolean;
  busy: boolean;
  snapshot: ProfileDraftSnapshot | null;
}

type Draft = ReturnType<typeof useProfileDraft>;

const ADVANCED_PATH = '/settings/profile';

const ProfileImages: React.FC<{
  draft: Draft;
  disabled: boolean;
  onProblem: (message: string | null) => void;
}> = ({ draft, disabled, onProblem }) => {
  const intl = useIntl();
  const header = usePreview(draft.header, draft.base.headerUrl);
  const avatar = usePreview(draft.avatar, draft.base.avatarUrl);
  const { chooseImage, removeImage } = draft;

  const pick = useCallback(
    (kind: ProfileImageKind, file: File) => {
      const problem = chooseImage(kind, file);
      const limit =
        kind === 'avatar'
          ? PROFILE_LIMITS.avatarBytes
          : PROFILE_LIMITS.headerBytes;

      onProblem(problem ? describeImageProblem(intl, problem, limit) : null);
    },
    [chooseImage, intl, onProblem],
  );

  const pickHeader = useCallback(
    (file: File) => {
      pick('header', file);
    },
    [pick],
  );
  const pickAvatar = useCallback(
    (file: File) => {
      pick('avatar', file);
    },
    [pick],
  );
  const removeHeader = useCallback(() => {
    removeImage('header');
  }, [removeImage]);
  const removeAvatar = useCallback(() => {
    removeImage('avatar');
  }, [removeImage]);

  return (
    <div
      className='profile-edit__images'
      role='group'
      aria-label={intl.formatMessage(messages.images)}
    >
      <ProfileImagePicker
        kind='header'
        src={header.src}
        hasImage={header.hasImage}
        disabled={disabled}
        changeLabel={intl.formatMessage(messages.headerChange)}
        removeLabel={intl.formatMessage(messages.headerRemove)}
        onPick={pickHeader}
        onRemove={removeHeader}
      />
      <ProfileImagePicker
        kind='avatar'
        src={avatar.src}
        hasImage={avatar.hasImage}
        disabled={disabled}
        changeLabel={intl.formatMessage(messages.avatarChange)}
        removeLabel={intl.formatMessage(messages.avatarRemove)}
        onPick={pickAvatar}
        onRemove={removeAvatar}
      />
    </div>
  );
};

const ProfileFieldRow: React.FC<{
  index: number;
  name: string;
  value: string;
  disabled: boolean;
  idPrefix: string;
  onChange: (index: number, key: 'name' | 'value', value: string) => void;
}> = ({ index, name, value, disabled, idPrefix, onChange }) => {
  const intl = useIntl();

  const handleName = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      onChange(index, 'name', event.target.value);
    },
    [index, onChange],
  );
  const handleValue = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      onChange(index, 'value', event.target.value);
    },
    [index, onChange],
  );

  return (
    <tr>
      <td>
        <input
          id={`${idPrefix}-name-${index}`}
          type='text'
          className='profile-edit__cell-input'
          value={name}
          maxLength={PROFILE_LIMITS.fieldText}
          disabled={disabled}
          autoComplete='off'
          aria-label={intl.formatMessage(messages.fieldLabel, {
            index: index + 1,
          })}
          onChange={handleName}
        />
      </td>
      <td>
        <input
          id={`${idPrefix}-value-${index}`}
          type='text'
          className='profile-edit__cell-input'
          value={value}
          maxLength={PROFILE_LIMITS.fieldText}
          disabled={disabled}
          autoComplete='off'
          aria-label={intl.formatMessage(messages.fieldValue, {
            index: index + 1,
          })}
          onChange={handleValue}
        />
      </td>
    </tr>
  );
};

const ProfileLinkFields: React.FC<{
  draft: Draft;
  disabled: boolean;
  idPrefix: string;
}> = ({ draft, disabled, idPrefix }) => {
  const intl = useIntl();
  const hintId = `${idPrefix}-fields-hint`;

  return (
    <fieldset className='profile-edit__links' aria-describedby={hintId}>
      <legend className='profile-edit__label'>
        {intl.formatMessage(messages.fieldsHeading)}
      </legend>
      <p id={hintId} className='lw-modal__hint'>
        {intl.formatMessage(messages.fieldsHint)}
      </p>

      <table
        className={classNames('profile-edit__table', {
          'profile-edit__table--disabled': disabled,
        })}
      >
        <thead>
          <tr>
            <th scope='col'>
              {intl.formatMessage(messages.fieldsColumnLabel)}
            </th>
            <th scope='col'>
              {intl.formatMessage(messages.fieldsColumnValue)}
            </th>
          </tr>
        </thead>
        <tbody>
          {draft.text.fields.map((field, index) => (
            <ProfileFieldRow
              key={index}
              index={index}
              name={field.name}
              value={field.value}
              disabled={disabled}
              idPrefix={idPrefix}
              onChange={draft.setField}
            />
          ))}
        </tbody>
      </table>
    </fieldset>
  );
};

const ProfileEditForm: React.FC<{
  account: CredentialAccountJSON;
  onClose: () => void;
  restoreDraft?: ProfileDraftSnapshot;
  statusRef: React.MutableRefObject<FormStatus>;
}> = ({ account, onClose, restoreDraft, statusRef }) => {
  const intl = useIntl();
  const formId = useId();
  const draft = useProfileDraft(toProfileBase(account), restoreDraft);
  const { busy, errors, save, setErrors } = useProfileSave(draft, onClose);
  const canSave = draft.dirty && !busy;

  statusRef.current = {
    dirty: draft.dirty,
    busy,
    snapshot: { text: draft.text, avatar: draft.avatar, header: draft.header },
  };

  useModalKeyboardInset();

  const history = useHistory() as ReturnType<typeof useHistory> | undefined;
  const handleAdvanced = useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;

      event.preventDefault();

      if (draft.dirty && !busy) {
        if (!window.confirm(intl.formatMessage(messages.discardMessage)))
          return;
        statusRef.current = { ...statusRef.current, dirty: false };
      }

      onClose();

      if (history && layoutFromWindow() === 'single-column') {
        history.push(outerPathFor(ADVANCED_PATH));
        return;
      }

      window.location.assign(ADVANCED_PATH);
    },
    [busy, draft.dirty, history, intl, onClose, statusRef],
  );

  const handleProblem = useCallback(
    (message: string | null) => {
      setErrors(message ? [message] : []);
    },
    [setErrors],
  );

  const handleSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      if (canSave) void save();
    },
    [canSave, save],
  );

  return (
    <ModalShell
      className='profile-edit'
      onClose={onClose}
      title={<FormattedMessage {...messages.title} />}
      footer={
        <ModalFooter
          aside={
            <a
              className='profile-edit__advanced'
              href={ADVANCED_PATH}
              onClick={handleAdvanced}
              title={intl.formatMessage(messages.advancedHint)}
            >
              {intl.formatMessage(messages.advanced)}
            </a>
          }
        >
          <ModalButton
            type='submit'
            form={formId}
            disabled={!canSave}
            aria-busy={busy}
          >
            {busy && (
              <span className='profile-edit__spinner' aria-hidden='true' />
            )}
            {intl.formatMessage(busy ? messages.saving : messages.save)}
          </ModalButton>
        </ModalFooter>
      }
    >
      <form
        id={formId}
        className='profile-edit__form'
        onSubmit={handleSubmit}
        noValidate
      >
        <ProfileImages
          draft={draft}
          disabled={busy}
          onProblem={handleProblem}
        />

        <CountedField
          id={`${formId}-display-name`}
          label={intl.formatMessage(messages.displayName)}
          value={draft.text.displayName}
          max={PROFILE_LIMITS.displayName}
          disabled={busy}
          autoComplete='nickname'
          onChange={draft.setDisplayName}
        />
        <CountedField
          id={`${formId}-note`}
          label={intl.formatMessage(messages.note)}
          value={draft.text.note}
          max={PROFILE_LIMITS.note}
          disabled={busy}
          multiline
          onChange={draft.setNote}
        />
        <ProfileLinkFields draft={draft} disabled={busy} idPrefix={formId} />

        {errors.length > 0 && (
          <ul className='profile-edit__errors' role='alert'>
            {[...new Set(errors)].map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}
      </form>
    </ModalShell>
  );
};

export const ProfileEditModal = forwardRef<
  ProfileEditModalRef,
  { onClose: () => void; restoreDraft?: ProfileDraftSnapshot }
>(({ onClose, restoreDraft }, ref) => {
  const intl = useIntl();
  const { state, retry } = useCredentials();
  const statusRef = useRef<FormStatus>({
    dirty: false,
    busy: false,
    snapshot: null,
  });

  useImperativeHandle(
    ref,
    () => ({
      getCloseConfirmationMessage: () => {
        const { dirty, busy, snapshot } = statusRef.current;

        if (!dirty || busy || !snapshot) return null;

        return {
          message: intl.formatMessage(messages.discardMessage),
          confirm: intl.formatMessage(messages.discardConfirm),
          props: { restoreDraft: snapshot },
        };
      },
    }),
    [intl],
  );

  if (state.status === 'ready') {
    return (
      <ProfileEditForm
        account={state.account}
        onClose={onClose}
        restoreDraft={restoreDraft}
        statusRef={statusRef}
      />
    );
  }

  return (
    <ModalShell
      className='profile-edit'
      onClose={onClose}
      title={<FormattedMessage {...messages.title} />}
    >
      {state.status === 'error' ? (
        <div className='lw-modal__empty' role='alert'>
          <p>
            <FormattedMessage {...messages.loadError} />
          </p>
          <ModalButton variant='text' onClick={retry}>
            <FormattedMessage {...messages.retry} />
          </ModalButton>
        </div>
      ) : (
        <p className='lw-modal__empty' role='status'>
          <FormattedMessage {...messages.loading} />
        </p>
      )}
    </ModalShell>
  );
});

ProfileEditModal.displayName = 'ProfileEditModal';

// eslint-disable-next-line import/no-default-export
export default ProfileEditModal;
