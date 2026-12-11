import { fromJS } from 'immutable';

import { COMPOSE_REPLY } from '../../actions/compose';
import { composeReducer as compose } from '../compose';

const replyAction = {
  type: COMPOSE_REPLY,
  status: fromJS({
    id: '9',
    visibility: 'public',
    language: 'ko',
    spoiler_text: '',
    mentions: [],
    account: { id: '2', acct: 'asher' },
  }),
};

describe('compose reducer: reply', () => {
  it('drops the poll of the draft it overwrites', () => {
    const poll: unknown = fromJS({
      options: ['a', 'b'],
      expires_in: 86400,
      multiple: false,
    });
    const drafted = compose(undefined, { type: '@@INIT' }).set(
      'poll',
      poll as null,
    );

    const state = compose(drafted, replyAction);

    expect(state.get('in_reply_to')).toBe('9');
    expect(state.get('poll')).toBeNull();
  });
});
