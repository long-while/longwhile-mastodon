import { useCallback } from 'react';

import { FormattedMessage, useIntl } from 'react-intl';

import ArrowBackIcon from '@/material-icons/400-24px/arrow_back.svg?react';
import { Icon } from 'mastodon/components/icon';
import { ButtonInTabsBar } from 'mastodon/features/ui/util/columns_context';

import { useAppHistory } from './router';

type OnClickCallback = () => void;

function useHandleClick(onClick?: OnClickCallback) {
  const history = useAppHistory();

  return useCallback(() => {
    if (onClick) {
      onClick();
    } else if (history.location.state?.fromMastodon) {
      history.goBack();
    } else {
      history.push('/');
    }
  }, [history, onClick]);
}

export const ColumnBackButton: React.FC<{
  onClick?: OnClickCallback;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
}> = ({ onClick, title, subtitle }) => {
  const intl = useIntl();
  const handleClick = useHandleClick(onClick);
  const label = intl.formatMessage({
    id: 'column_back_button.label',
    defaultMessage: 'Back',
  });

  const component = (
    <button
      onClick={handleClick}
      className='column-back-button'
      aria-label={title ? label : undefined}
    >
      <Icon
        id='chevron-left'
        icon={ArrowBackIcon}
        className='column-back-button__icon'
      />
      {title ? (
        <span className='column-back-button__titles' aria-hidden>
          <span className='column-back-button__title'>{title}</span>
          {subtitle && (
            <span className='column-back-button__subtitle'>{subtitle}</span>
          )}
        </span>
      ) : (
        <FormattedMessage id='column_back_button.label' defaultMessage='Back' />
      )}
    </button>
  );

  return <ButtonInTabsBar>{component}</ButtonInTabsBar>;
};
