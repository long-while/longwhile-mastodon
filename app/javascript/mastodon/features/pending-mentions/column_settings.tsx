import { useCallback } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import { PENDING_MENTION_DISMISS_SETTING } from 'mastodon/actions/pending_mentions';
import { changeSetting } from 'mastodon/actions/settings';
import { RadioButton } from 'mastodon/components/radio_button';
import { selectPendingMentionDismissAction } from 'mastodon/selectors/settings';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

const ASK = 'ask';

const messages = defineMessages({
  ask: {
    id: 'pending-mentions.settings.ask',
    defaultMessage: 'Ask every time',
  },
  favourite: {
    id: 'pending-mentions.settings.favourite',
    defaultMessage: 'Favourite and remove right away',
  },
  plain: {
    id: 'pending-mentions.settings.plain',
    defaultMessage: 'Remove right away without notifying',
  },
});

export const PendingMentionsColumnSettings: React.FC = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const current = useAppSelector(selectPendingMentionDismissAction) ?? ASK;

  const handleChange = useCallback(
    ({ target }: React.ChangeEvent<HTMLInputElement>) => {
      const value = target.value === ASK ? null : target.value;
      dispatch(changeSetting([...PENDING_MENTION_DISMISS_SETTING], value));
    },
    [dispatch],
  );

  return (
    <div className='column-settings'>
      <section>
        <h3>
          <FormattedMessage
            id='pending-mentions.settings.title'
            defaultMessage='When you tap Stop waiting'
          />
        </h3>

        <div className='column-settings__row' role='radiogroup'>
          {(
            [
              [ASK, messages.ask],
              ['favourite', messages.favourite],
              ['plain', messages.plain],
            ] as const
          ).map(([value, label]) => (
            <RadioButton
              key={value}
              name='pending_mentions_dismiss_action'
              value={value}
              label={intl.formatMessage(label)}
              checked={current === value}
              onChange={handleChange}
            />
          ))}
        </div>
      </section>
    </div>
  );
};
