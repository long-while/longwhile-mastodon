import type { ReactNode } from 'react';
import { useId } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import classNames from 'classnames';

import CloseIcon from '@/styles/bird-theme-svg/x.svg?react';
import { IconButton } from 'mastodon/components/icon_button';

const messages = defineMessages({
  close: { id: 'lightbox.close', defaultMessage: 'Close' },
});

interface ModalShellProps {
  title: ReactNode;
  onClose?: () => void;
  leading?: ReactNode;
  subtitle?: ReactNode;
  footer?: ReactNode;
  className?: string;
  bodyClassName?: string;
  flush?: boolean;
  size?: 'task' | 'wide';
  titleFor?: string;
  children?: ReactNode;
}

export const ModalShell: React.FC<ModalShellProps> = ({
  title,
  onClose,
  leading,
  subtitle,
  footer,
  className,
  bodyClassName,
  flush,
  size = 'task',
  titleFor,
  children,
}) => {
  const intl = useIntl();
  const titleId = useId();

  const titleNode = titleFor ? (
    <label className='lw-modal__title' id={titleId} htmlFor={titleFor}>
      {title}
    </label>
  ) : (
    <h2 className='lw-modal__title' id={titleId}>
      {title}
    </h2>
  );

  return (
    <div
      className={classNames(
        'modal-root__modal',
        'lw-modal',
        `lw-modal--${size}`,
        className,
      )}
      role='dialog'
      aria-modal='true'
      aria-labelledby={titleId}
    >
      <div className='lw-modal__header'>
        {leading}
        <div className='lw-modal__heading'>
          {titleNode}
          {subtitle && <p className='lw-modal__subtitle'>{subtitle}</p>}
        </div>
        {onClose && (
          <IconButton
            className='lw-modal__close'
            title={intl.formatMessage(messages.close)}
            icon='times'
            iconComponent={CloseIcon}
            onClick={onClose}
          />
        )}
      </div>

      <div
        className={classNames('lw-modal__body', bodyClassName, {
          'lw-modal__body--flush': flush,
        })}
      >
        {children}
      </div>

      {footer}
    </div>
  );
};

interface ModalFooterProps {
  aside?: ReactNode;
  block?: boolean;
  children?: ReactNode;
}

export const ModalFooter: React.FC<ModalFooterProps> = ({
  aside,
  block,
  children,
}) => (
  <div
    className={classNames('lw-modal__footer', {
      'lw-modal__footer--block': block,
    })}
  >
    {aside && <div className='lw-modal__footer__aside'>{aside}</div>}
    {children}
  </div>
);

interface ModalButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type'> {
  variant?: 'primary' | 'outline' | 'text' | 'danger' | 'danger-text';
  type?: 'button' | 'submit';
}

export const ModalButton: React.FC<ModalButtonProps> = ({
  variant = 'primary',
  type = 'button',
  className,
  children,
  ...props
}) => (
  <button
    type={type}
    className={classNames(
      'lw-modal__button',
      `lw-modal__button--${variant}`,
      className,
    )}
    {...props}
  >
    {children}
  </button>
);
