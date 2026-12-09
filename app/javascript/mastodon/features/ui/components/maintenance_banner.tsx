import { useCallback, useState, useSyncExternalStore } from 'react';

import { FormattedMessage } from 'react-intl';

import {
  isServerUnavailable,
  probeServer,
  subscribeServerAvailability,
} from 'mastodon/utils/server_availability';

export const MaintenanceBanner: React.FC = () => {
  const unavailable = useSyncExternalStore(
    subscribeServerAvailability,
    isServerUnavailable,
  );
  const [checking, setChecking] = useState(false);

  const handleRetry = useCallback(() => {
    setChecking(true);
    void probeServer().finally(() => {
      setChecking(false);
    });
  }, []);

  if (!unavailable) return null;

  return (
    <div className='lw-maintenance-banner' role='status' aria-live='polite'>
      <span className='lw-maintenance-banner__text'>
        <FormattedMessage
          id='maintenance_banner.message'
          defaultMessage='The server is under maintenance'
        />
      </span>
      <button
        type='button'
        className='lw-maintenance-banner__retry'
        onClick={handleRetry}
        disabled={checking}
      >
        <FormattedMessage
          id='maintenance_banner.retry'
          defaultMessage='Retry'
        />
      </button>
    </div>
  );
};
