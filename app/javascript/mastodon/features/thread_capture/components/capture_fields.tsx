import { useCallback, useId } from 'react';

import { useIntl } from 'react-intl';

import { messages } from '../messages';
import type { CapturePost } from '../model';
import type { CaptureRange } from '../range';

export interface CaptureFormOptions {
  includeMedia: boolean;
  anonymize: boolean;
  showTime: boolean;
  embedImages: boolean;
}

const RANGES: { value: CaptureRange; message: keyof typeof messages }[] = [
  { value: 'thread', message: 'rangeThread' },
  { value: 'upto', message: 'rangeUpto' },
  { value: 'custom', message: 'rangeCustom' },
];

export const RangeField: React.FC<{
  value: CaptureRange;
  onChange: (value: CaptureRange) => void;
}> = ({ value, onChange }) => {
  const intl = useIntl();
  const name = useId();

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(e.target.value as CaptureRange);
    },
    [onChange],
  );

  return (
    <fieldset className='thread-capture-modal__group'>
      <legend className='thread-capture-modal__legend'>
        {intl.formatMessage(messages.rangeLabel)}
      </legend>
      {RANGES.map((range) => (
        <label key={range.value} className='thread-capture-modal__choice'>
          <input
            type='radio'
            name={name}
            value={range.value}
            checked={value === range.value}
            onChange={handleChange}
          />
          {intl.formatMessage(messages[range.message])}
        </label>
      ))}
    </fieldset>
  );
};

const plainText = (html: string) =>
  new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ??
  '';

const PickRow: React.FC<{
  post: CapturePost;
  checked: boolean;
  onToggle: (id: string) => void;
}> = ({ post, checked, onToggle }) => {
  const handleChange = useCallback(() => {
    onToggle(post.id);
  }, [onToggle, post.id]);

  const name = plainText(post.account.displayNameHtml) || post.account.username;
  const text = plainText(post.spoilerHtml || post.contentHtml);

  return (
    <label className='thread-capture-modal__pick'>
      <input type='checkbox' checked={checked} onChange={handleChange} />
      <span className='thread-capture-modal__pick-text'>
        <strong>{name}</strong> {text}
      </span>
    </label>
  );
};

export const PickList: React.FC<{
  posts: readonly CapturePost[];
  picked: ReadonlySet<string>;
  onToggle: (id: string) => void;
}> = ({ posts, picked, onToggle }) => (
  <div className='thread-capture-modal__picks'>
    {posts.map((post) => (
      <PickRow
        key={post.id}
        post={post}
        checked={picked.has(post.id)}
        onToggle={onToggle}
      />
    ))}
  </div>
);

const OPTION_FIELDS: {
  key: keyof CaptureFormOptions;
  message: keyof typeof messages;
}[] = [
  { key: 'includeMedia', message: 'optionMedia' },
  { key: 'anonymize', message: 'optionAnonymize' },
  { key: 'showTime', message: 'optionTime' },
  { key: 'embedImages', message: 'optionEmbed' },
];

export const OptionsField: React.FC<{
  value: CaptureFormOptions;
  onChange: (key: keyof CaptureFormOptions, checked: boolean) => void;
}> = ({ value, onChange }) => {
  const intl = useIntl();

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(e.target.name as keyof CaptureFormOptions, e.target.checked);
    },
    [onChange],
  );

  return (
    <fieldset className='thread-capture-modal__group'>
      <legend className='thread-capture-modal__legend'>
        {intl.formatMessage(messages.optionsLabel)}
      </legend>
      {OPTION_FIELDS.map((field) => (
        <label key={field.key} className='thread-capture-modal__choice'>
          <input
            type='checkbox'
            name={field.key}
            checked={value[field.key]}
            onChange={handleChange}
          />
          {intl.formatMessage(messages[field.message])}
        </label>
      ))}
    </fieldset>
  );
};
