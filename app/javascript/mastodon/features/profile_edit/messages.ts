import type { IntlShape } from 'react-intl';
import { defineMessages } from 'react-intl';

import { formatMegabytes } from './limits';
import type { ImageProblem } from './limits';
import type { ServerErrors } from './types';

export const messages = defineMessages({
  title: { id: 'profile_edit.title', defaultMessage: 'Edit profile' },
  save: { id: 'profile_edit.save', defaultMessage: 'Save' },
  saving: { id: 'profile_edit.saving', defaultMessage: 'Saving…' },
  loading: {
    id: 'profile_edit.loading',
    defaultMessage: 'Loading your profile…',
  },
  loadError: {
    id: 'profile_edit.load_error',
    defaultMessage: 'Could not load your profile.',
  },
  retry: { id: 'profile_edit.retry', defaultMessage: 'Try again' },
  discardMessage: {
    id: 'profile_edit.discard_message',
    defaultMessage: 'You have unsaved changes to your profile. Discard them?',
  },
  discardConfirm: {
    id: 'profile_edit.discard_confirm',
    defaultMessage: 'Discard',
  },
  errTooLong: {
    id: 'profile_edit.err_too_long',
    defaultMessage: 'is too long',
  },
  errBlank: { id: 'profile_edit.err_blank', defaultMessage: "can't be blank" },
  errInvalid: { id: 'profile_edit.err_invalid', defaultMessage: 'is invalid' },
  images: { id: 'profile_edit.images', defaultMessage: 'Profile images' },
  headerChange: {
    id: 'profile_edit.header_change',
    defaultMessage: 'Change header image',
  },
  headerRemove: {
    id: 'profile_edit.header_remove',
    defaultMessage: 'Remove header image',
  },
  avatarChange: {
    id: 'profile_edit.avatar_change',
    defaultMessage: 'Change profile photo',
  },
  avatarRemove: {
    id: 'profile_edit.avatar_remove',
    defaultMessage: 'Remove profile photo',
  },
  displayName: { id: 'profile_edit.display_name', defaultMessage: 'Name' },
  note: { id: 'profile_edit.note', defaultMessage: 'Bio' },
  fieldsHeading: {
    id: 'profile_edit.fields_heading',
    defaultMessage: 'Extra info',
  },
  fieldsHint: {
    id: 'profile_edit.fields_hint',
    defaultMessage: 'Add details such as profile links or belongings.',
  },
  fieldsColumnLabel: {
    id: 'profile_edit.fields_column_label',
    defaultMessage: 'Label',
  },
  fieldsColumnValue: {
    id: 'profile_edit.fields_column_value',
    defaultMessage: 'Content',
  },
  fieldLabel: {
    id: 'profile_edit.field_label',
    defaultMessage: 'Label {index}',
  },
  fieldValue: {
    id: 'profile_edit.field_value',
    defaultMessage: 'Content {index}',
  },
  advanced: {
    id: 'profile_edit.advanced',
    defaultMessage: 'Advanced settings',
  },
  advancedHint: {
    id: 'profile_edit.advanced_hint',
    defaultMessage: 'Private account, read receipts and more',
  },
  imageType: {
    id: 'profile_edit.error_image_type',
    defaultMessage: 'Only PNG, JPEG, GIF and WebP images can be used.',
  },
  imageSize: {
    id: 'profile_edit.error_image_size',
    defaultMessage: 'Images can be up to {size}.',
  },
  errorNetwork: {
    id: 'profile_edit.error_network',
    defaultMessage:
      'Could not reach the server. Check your connection and try again.',
  },
  errorTooLarge: {
    id: 'profile_edit.error_too_large',
    defaultMessage: 'The images are too large to upload.',
  },
  errorGeneric: {
    id: 'profile_edit.error_generic',
    defaultMessage: 'Could not save your profile. Please try again.',
  },
  errorWithField: {
    id: 'profile_edit.error_with_field',
    defaultMessage: '{field}: {message}',
  },
  attrAvatar: {
    id: 'profile_edit.attr_avatar',
    defaultMessage: 'Profile photo',
  },
  attrHeader: {
    id: 'profile_edit.attr_header',
    defaultMessage: 'Header image',
  },
});

const attributeLabel = (intl: IntlShape, attribute: string) => {
  if (attribute === 'display_name') {
    return intl.formatMessage(messages.displayName);
  }
  if (attribute === 'note') return intl.formatMessage(messages.note);
  if (attribute.startsWith('fields')) {
    return intl.formatMessage(messages.fieldsHeading);
  }
  if (attribute.startsWith('avatar')) {
    return intl.formatMessage(messages.attrAvatar);
  }
  if (attribute.startsWith('header')) {
    return intl.formatMessage(messages.attrHeader);
  }
  return null;
};

const HANGUL = /[가-힣]/;
const CODE_MESSAGES: Record<string, keyof typeof messages> = {
  ERR_TOO_LONG: 'errTooLong',
  ERR_BLANK: 'errBlank',
  ERR_INVALID: 'errInvalid',
};

const describeCode = (intl: IntlShape, code?: string): string | null => {
  const key = code ? CODE_MESSAGES[code] : undefined;

  return key ? intl.formatMessage(messages[key]) : null;
};

export const describeServerErrors = (
  intl: IntlShape,
  errors: ServerErrors,
): string[] => {
  if (errors.kind === 'network') {
    return [intl.formatMessage(messages.errorNetwork)];
  }
  if (errors.kind === 'too_large') {
    return [intl.formatMessage(messages.errorTooLarge)];
  }
  if (errors.items.length === 0) {
    return [intl.formatMessage(messages.errorGeneric)];
  }

  return errors.items.map(({ attribute, description, code }) => {
    const field = attribute ? attributeLabel(intl, attribute) : null;
    const message = HANGUL.test(description)
      ? description
      : (describeCode(intl, code) ?? description);

    return field
      ? intl.formatMessage(messages.errorWithField, { field, message })
      : message;
  });
};

export const describeImageProblem = (
  intl: IntlShape,
  problem: ImageProblem,
  maxBytes: number,
): string =>
  problem === 'type'
    ? intl.formatMessage(messages.imageType)
    : intl.formatMessage(messages.imageSize, {
        size: formatMegabytes(maxBytes),
      });
