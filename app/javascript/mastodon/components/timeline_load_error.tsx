import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { Button } from 'mastodon/components/button';

const messages = defineMessages({
  retry: { id: 'timeline.retry', defaultMessage: 'Try again' },
});

export const TimelineLoadError: React.FC<{
  onRetry: () => void;
  message?: React.ReactNode;
}> = ({ onRetry, message }) => {
  const intl = useIntl();

  return (
    <div role='alert' className='error-column'>
      <div className='error-column__message'>
        <p>
          {message ?? (
            <FormattedMessage
              id='timeline.load_failed'
              defaultMessage='Could not load posts. Check your connection and try again.'
            />
          )}
        </p>
        <div className='error-column__message__actions'>
          <Button onClick={onRetry}>
            {intl.formatMessage(messages.retry)}
          </Button>
        </div>
      </div>
    </div>
  );
};
