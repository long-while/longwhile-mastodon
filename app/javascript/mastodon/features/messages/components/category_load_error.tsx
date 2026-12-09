import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { ModalButton } from 'mastodon/components/modal_shell';

const messages = defineMessages({
  retry: { id: 'messages.categories.retry', defaultMessage: 'Try again' },
});

export const CategoryLoadError: React.FC<{ onRetry: () => void }> = ({
  onRetry,
}) => {
  const intl = useIntl();

  return (
    <div role='alert' className='dm-category-modal__retry'>
      <p className='lw-modal__hint'>
        <FormattedMessage
          id='messages.categories.load_error'
          defaultMessage='Could not load your categories.'
        />
      </p>
      <ModalButton variant='text' onClick={onRetry}>
        {intl.formatMessage(messages.retry)}
      </ModalButton>
    </div>
  );
};
