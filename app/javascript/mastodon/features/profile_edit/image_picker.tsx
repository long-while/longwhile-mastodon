import { useCallback, useRef } from 'react';

import classNames from 'classnames';

import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import CameraIcon from '@/material-icons/400-24px/photo_camera.svg?react';
import { Icon } from 'mastodon/components/icon';

import { PROFILE_IMAGE_TYPES } from './limits';
import type { ProfileImageKind } from './types';

interface ProfileImagePickerProps {
  kind: ProfileImageKind;
  src: string | null;
  hasImage: boolean;
  disabled: boolean;
  changeLabel: string;
  removeLabel: string;
  onPick: (file: File) => void;
  onRemove: () => void;
}

export const ProfileImagePicker: React.FC<ProfileImagePickerProps> = ({
  kind,
  src,
  hasImage,
  disabled,
  changeLabel,
  removeLabel,
  onPick,
  onRemove,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleOpen = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];

      event.target.value = '';
      if (file) onPick(file);
    },
    [onPick],
  );

  return (
    <div
      className={classNames(
        'profile-edit__image',
        `profile-edit__image--${kind}`,
      )}
    >
      {src ? (
        <img className='profile-edit__image__img' src={src} alt='' />
      ) : (
        <span className='profile-edit__image__empty' aria-hidden='true' />
      )}

      <div className='profile-edit__image__actions'>
        <button
          type='button'
          className='profile-edit__image__pick'
          aria-label={changeLabel}
          disabled={disabled}
          onClick={handleOpen}
        >
          <Icon id='profile-edit-camera' icon={CameraIcon} />
        </button>

        {hasImage && (
          <button
            type='button'
            className='profile-edit__image__remove'
            aria-label={removeLabel}
            disabled={disabled}
            onClick={onRemove}
          >
            <Icon id='profile-edit-remove' icon={CloseIcon} />
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type='file'
        name={kind}
        accept={PROFILE_IMAGE_TYPES.join(',')}
        hidden
        tabIndex={-1}
        onChange={handleChange}
      />
    </div>
  );
};
