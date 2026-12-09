import { useCallback, useState } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import ComputerIcon from '@/material-icons/400-24px/computer.svg?react';
import { showAlertForError } from 'mastodon/actions/alerts';
import { apiUpdateDeckLayout } from 'mastodon/api/web_layout';
import { Icon } from 'mastodon/components/icon';
import { forceSingleColumn } from 'mastodon/initial_state';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

const messages = defineMessages({
  turnOn: {
    id: 'navigation_panel.deck_layout.on',
    defaultMessage: 'PC deck layout',
  },
  turnOff: {
    id: 'navigation_panel.deck_layout.off',
    defaultMessage: 'Back to single column',
  },
});

export const DECK_HOME_PATH = '/deck/getting-started';
export const SINGLE_COLUMN_HOME_PATH = '/home';

export const DeckLayoutToggle: React.FC = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const isMobileLayout = useAppSelector(
    (state) => state.meta.get('layout') === 'mobile',
  );
  const [busy, setBusy] = useState(false);
  const deckOn = !forceSingleColumn;

  const handleClick = useCallback(() => {
    if (busy) return;

    setBusy(true);

    apiUpdateDeckLayout(!deckOn)
      .then(() => {
        window.location.assign(
          deckOn ? SINGLE_COLUMN_HOME_PATH : DECK_HOME_PATH,
        );
      })
      .catch((error: unknown) => {
        setBusy(false);
        dispatch(showAlertForError(error));
      });
  }, [busy, deckOn, dispatch]);

  if (isMobileLayout) return null;

  return (
    <button
      type='button'
      className='column-link column-link--transparent navigation-panel__deck-toggle'
      disabled={busy}
      onClick={handleClick}
    >
      <Icon id='computer' icon={ComputerIcon} className='column-link__icon' />
      <span>
        {intl.formatMessage(deckOn ? messages.turnOff : messages.turnOn)}
      </span>
    </button>
  );
};
