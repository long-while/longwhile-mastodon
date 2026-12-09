import { useCallback } from 'react';

import classNames from 'classnames';

interface CountedFieldProps {
  id: string;
  value: string;
  max: number;
  disabled: boolean;
  onChange: (value: string) => void;
  label?: string;
  ariaLabel?: string;
  caption?: string;
  multiline?: boolean;
  autoComplete?: string;
  className?: string;
}

export const CountedField: React.FC<CountedFieldProps> = ({
  id,
  value,
  max,
  disabled,
  onChange,
  label,
  ariaLabel,
  caption,
  multiline,
  autoComplete,
  className,
}) => {
  const countId = `${id}-count`;
  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      onChange(event.target.value);
    },
    [onChange],
  );
  const common = {
    id,
    value,
    disabled,
    caption,
    maxLength: max,
    'aria-label': label ? undefined : ariaLabel,
    'aria-describedby': countId,
    className: classNames('lw-modal__input', 'profile-edit__input'),
  };

  return (
    <div
      className={classNames('profile-edit__field', className, {
        'profile-edit__field--multiline': multiline,
      })}
    >
      <div
        className={classNames('profile-edit__box', {
          'profile-edit__box--disabled': disabled,
        })}
      >
        <div className='profile-edit__head'>
          {label ? (
            <label className='profile-edit__label' htmlFor={id}>
              {label}
            </label>
          ) : (
            <span className='profile-edit__label' aria-hidden='true'>
              {caption}
            </span>
          )}

          <span id={countId} className='profile-edit__count'>
            {value.length}/{max}
          </span>
        </div>

        {multiline ? (
          <textarea {...common} rows={4} onChange={handleChange} />
        ) : (
          <input
            {...common}
            type='text'
            autoComplete={autoComplete ?? 'off'}
            onChange={handleChange}
          />
        )}
      </div>
    </div>
  );
};
