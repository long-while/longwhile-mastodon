import { FormattedMessage } from 'react-intl';

export type PushError = 'denied' | 'unsupported' | 'server' | 'failed';

const MESSAGES: Record<PushError, React.ReactNode> = {
  denied: (
    <FormattedMessage
      id='notifications.push_error.denied'
      defaultMessage='Push notifications are blocked because notification permission was denied. Allow notifications for this site in your browser or device settings.'
    />
  ),
  unsupported: (
    <FormattedMessage
      id='notifications.push_error.unsupported'
      defaultMessage='This browser cannot receive push notifications. On iPhone and iPad, open the app added to your Home Screen from Safari (iOS 16.4 or later).'
    />
  ),
  server: (
    <FormattedMessage
      id='notifications.push_error.server'
      defaultMessage='Could not register push notifications with the server. Please try again later.'
    />
  ),
  failed: (
    <FormattedMessage
      id='notifications.push_error.failed'
      defaultMessage='Could not turn on push notifications. Please try again later.'
    />
  ),
};

const RETRYABLE: PushError[] = ['server', 'failed'];

export const PushErrorHint: React.FC<{
  error: PushError | null;
  onRetry?: () => void;
}> = ({ error, onRetry }) => {
  if (!error) return null;

  return (
    <section className='push-error-hint' role='alert'>
      <span className='warning-hint'>
        {MESSAGES[error]}{' '}
        {onRetry && RETRYABLE.includes(error) && (
          <button type='button' className='link-button' onClick={onRetry}>
            <FormattedMessage
              id='notifications.push_error.retry'
              defaultMessage='Try again'
            />
          </button>
        )}
      </span>
    </section>
  );
};

export const resolvePushError = ({
  storedError,
  pushSupported,
  browserPermission,
}: {
  storedError: PushError | null;
  pushSupported: boolean;
  browserPermission: string | undefined;
}): PushError | null => {
  if (storedError) return storedError;
  if (!pushSupported) return 'unsupported';
  if (browserPermission === 'denied') return 'denied';

  return null;
};
