import { fromJS } from 'immutable';

import { connectTimelineStream } from '../streaming';

interface Handlers {
  onReceive: (data: { event: string; payload: string }) => void;
}

let handlers: Handlers | null = null;
const received = { type: 'dm_rooms/message_received' };

vi.mock('../../initial_state', () => ({ dmChatEnabled: true, me: '1' }));
vi.mock('../../locales', () => ({ getLocale: () => ({ messages: {} }) }));

vi.mock('../../stream', () => ({
  connectStream:
    (
      _channel: string,
      _params: unknown,
      build: (dispatch: unknown, getState: unknown) => Handlers,
    ) =>
    (dispatch: unknown, getState: unknown) => {
      handlers = build(dispatch, getState);
      return () => undefined;
    },
}));

vi.mock('../dm_rooms', () => ({
  pollDmChat: vi.fn(),
  dmChatStreamUpdate: () => ({ type: 'dm_rooms/stream_update' }),
  setDmStreamConnected: vi.fn(),
  dmMessageReceived: () => received,
  updateDmReadState: vi.fn(),
}));

vi.mock('../conversations', () => ({
  updateConversations: () => ({ type: 'conversations/update' }),
}));

const run = (sounds: Record<string, boolean>) => {
  const dispatched: unknown[] = [];
  const state = fromJS({ settings: { notifications: { sounds } } });
  const dispatch = (action: unknown) => {
    dispatched.push(action);
    return action;
  };

  const connect = connectTimelineStream('home', 'user') as unknown as (
    d: typeof dispatch,
    g: () => typeof state,
  ) => void;
  connect(dispatch, () => state);
  handlers?.onReceive({
    event: 'conversation',
    payload: JSON.stringify({ id: '9', last_status: { account: { id: '2' } } }),
  });

  return dispatched;
};

describe('DM arrival sound', () => {
  it('plays while the mention sound is on', () => {
    expect(run({ mention: true })).toContain(received);
  });

  it('stays quiet when notification sounds are turned off', () => {
    expect(run({ mention: false })).not.toContain(received);
  });
});
