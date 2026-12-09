import { useCallback, useState } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import { Icon } from 'mastodon/components/icon';
import { domain } from 'mastodon/initial_state';
import { useAppSelector } from 'mastodon/store';

import {
  closeDesktopPromoRound,
  isMobileDevice,
  readDesktopPromoState,
  shouldShowDesktopPromo,
} from '../desktop_promo';
import { useInstalledMark } from '../use_record_install';

const EDITION_URL = 'https://kre.pe/QTRx';

const messages = defineMessages({
  close: { id: 'pwa.desktop_promo.close', defaultMessage: 'Close' },
  qr: {
    id: 'pwa.desktop_promo.qr',
    defaultMessage: 'QR code to open {domain} on your phone',
  },
});

const useShouldShow = () => {
  const installedMark = useInstalledMark();
  const mobileLayout = useAppSelector(
    (state) => state.meta.get('layout') === 'mobile',
  );
  const [state, setState] = useState(readDesktopPromoState);

  const close = useCallback(() => {
    setState(closeDesktopPromoRound(Date.now()));
  }, []);

  const visible = shouldShowDesktopPromo({
    state,
    now: Date.now(),
    installedMark,
    mobileDevice: isMobileDevice({
      userAgent: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints,
    }),
    mobileLayout,
  });

  return { visible, close };
};

export const DesktopPromoCard: React.FC = () => {
  const intl = useIntl();
  const { visible, close } = useShouldShow();

  if (!visible) return null;

  return (
    <aside className='desktop-promo'>
      <div className='desktop-promo__text'>
        <strong className='desktop-promo__title'>
          <FormattedMessage
            id='pwa.desktop_promo.title'
            defaultMessage='{edition} works as a mobile web app.'
            values={{
              edition: (
                <a
                  className='desktop-promo__edition'
                  href={EDITION_URL}
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  <FormattedMessage
                    id='pwa.desktop_promo.edition'
                    defaultMessage='Longwhile Edition'
                  />
                </a>
              ),
            }}
          />
        </strong>
        <p>
          <FormattedMessage
            id='pwa.desktop_promo.features'
            defaultMessage='Use chat-style DMs, mentions to reply to, and text formatting on your phone too.'
          />
        </p>
        <p>
          <FormattedMessage
            id='pwa.desktop_promo.how'
            defaultMessage='Open {domain} in your phone’s browser and tap “Install app” — that’s it!'
            values={{ domain: <strong>{domain}</strong> }}
          />
        </p>
      </div>

      <img
        className='desktop-promo__qr'
        src='/webapp-qr'
        width={88}
        height={88}
        alt={intl.formatMessage(messages.qr, { domain })}
      />

      <button
        type='button'
        className='desktop-promo__close'
        onClick={close}
        aria-label={intl.formatMessage(messages.close)}
        title={intl.formatMessage(messages.close)}
      >
        <Icon id='times' icon={CloseIcon} />
      </button>
    </aside>
  );
};
