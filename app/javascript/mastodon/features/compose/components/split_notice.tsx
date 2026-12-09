import { FormattedMessage } from 'react-intl';

import { Avatar } from 'mastodon/components/avatar';
import { me } from 'mastodon/initial_state';
import { useAppSelector } from 'mastodon/store';

import { MAX_SPLIT_PARTS } from '../util/split_long_text';

const TooLong: React.FC = () => (
  <div className='compose-split compose-split--error' role='alert'>
    <FormattedMessage
      id='compose_form.split.too_long'
      defaultMessage='Too long to split. A post can be split into at most {max} posts.'
      values={{ max: MAX_SPLIT_PARTS }}
    />
  </div>
);

export const SplitNotice: React.FC<{ parts: string[] | null }> = ({
  parts,
}) => {
  const account = useAppSelector((state) =>
    me ? state.accounts.get(me) : undefined,
  );

  if (!parts) return <TooLong />;

  return (
    <div className='compose-split' aria-live='polite'>
      <p className='compose-split__title'>
        <FormattedMessage
          id='compose_form.split.title'
          defaultMessage='This will be posted as a thread of {count} posts.'
          values={{ count: parts.length }}
        />
      </p>
      <ol className='compose-split__posts'>
        {parts.map((part, index) => (
          <li key={index} className='compose-split__post'>
            <div className='compose-split__rail'>
              <Avatar account={account} size={32} />
            </div>
            <div className='compose-split__body'>
              <p className='compose-split__text'>{part}</p>
              <span className='compose-split__index'>
                {index + 1}/{parts.length}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
};
