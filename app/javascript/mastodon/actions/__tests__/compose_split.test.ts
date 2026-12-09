import { configureStore } from '@reduxjs/toolkit';

import { rootReducer } from 'mastodon/reducers';

import { changeCompose, submitCompose } from '../compose';

interface PostCall {
  data: Record<string, unknown>;
  key: string;
}

const calls: PostCall[] = [];
let failAt: number | null = null;
let normalRequests = 0;

vi.mock('mastodon/initial_state', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  maxCharacters: 30,
}));

vi.mock('../../api', () => ({
  default: () => ({
    request: () => {
      normalRequests += 1;
      return new Promise(() => undefined);
    },
    post: (
      _url: string,
      data: Record<string, unknown>,
      config: { headers: Record<string, string> },
    ) => {
      const index = calls.length;
      calls.push({ data, key: config.headers['Idempotency-Key'] ?? '' });

      if (index === failAt) {
        return Promise.reject(new Error('network down'));
      }

      return Promise.resolve({
        data: {
          id: `s${index}`,
          tags: [],
          visibility: data.visibility,
          in_reply_to_id: data.in_reply_to_id,
          account: { id: '1', username: 'alice' },
        },
      });
    },
  }),
}));

const makeStore = () =>
  configureStore({
    reducer: rootReducer,
    middleware: (getDefault) =>
      getDefault({ serializableCheck: false, immutableCheck: false }),
  });

const LONG = Array.from({ length: 6 }, (_, i) => `문장 ${i} 끝이다.`).join(' ');

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  calls.length = 0;
  failAt = null;
  normalRequests = 0;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('submitCompose with a post over the limit', () => {
  it('posts the parts as a self-reply chain with distinct idempotency keys', async () => {
    const store = makeStore();
    store.dispatch(changeCompose(LONG));

    store.dispatch(submitCompose() as never);
    await flush();

    expect(calls.length).toBeGreaterThan(1);
    expect(calls[0]?.data.in_reply_to_id).toBeNull();
    calls.slice(1).forEach((call, index) => {
      expect(call.data.in_reply_to_id).toBe(`s${index}`);
      expect(call.data.media_ids).toBeUndefined();
    });
    expect(new Set(calls.map((call) => call.key)).size).toBe(calls.length);
    expect(
      calls
        .map((call) => call.data.status as string)
        .join(' ')
        .replace(/\s/g, ''),
    ).toBe(LONG.replace(/\s/g, ''));

    const compose = store.getState().compose;
    expect(compose.get('text')).toBe('');
    expect(compose.get('is_submitting')).toBe(false);
  });

  it('puts the unposted rest back in the composer as a reply to the last posted part', async () => {
    const store = makeStore();
    store.dispatch(changeCompose(LONG));
    failAt = 1;

    store.dispatch(submitCompose() as never);
    await flush();

    const compose = store.getState().compose;
    const firstPart = calls[0]?.data.status as string;

    expect(compose.get('in_reply_to')).toBe('s0');
    expect(compose.get('is_submitting')).toBe(false);
    expect((compose.get('text') as string).replace(/\s/g, '')).toBe(
      LONG.replace(/\s/g, '').slice(firstPart.replace(/\s/g, '').length),
    );
  });

  it('keeps the composer untouched when the first part fails', async () => {
    const store = makeStore();
    store.dispatch(changeCompose(LONG));
    failAt = 0;

    store.dispatch(submitCompose() as never);
    await flush();

    const compose = store.getState().compose;
    expect(calls).toHaveLength(1);
    expect(compose.get('text')).toBe(LONG);
    expect(compose.get('in_reply_to')).toBeNull();
  });

  it('posts a post within the limit through the normal path', () => {
    const store = makeStore();
    store.dispatch(changeCompose('짧은 글'));

    store.dispatch(submitCompose() as never);

    expect(calls).toHaveLength(0);
    expect(normalRequests).toBe(1);
  });
});
