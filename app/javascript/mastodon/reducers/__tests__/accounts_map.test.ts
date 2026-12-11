import {
  accountsLookupFailedReducer,
  accountsMapReducer,
} from '../accounts_map';

const fail = (status?: number) => ({
  type: 'ACCOUNT_LOOKUP_FAIL',
  acct: 'Someone',
  error: status ? { response: { status } } : new Error('Network Error'),
});

describe('accounts_map — lookup failures', () => {
  it('records null only for a missing account', () => {
    expect(accountsMapReducer({}, fail(404))).toEqual({ someone: null });
    expect(accountsMapReducer({}, fail(500))).toEqual({});
    expect(accountsMapReducer({}, fail())).toEqual({});
  });

  it('flags connection and server failures, not a missing account', () => {
    expect(accountsLookupFailedReducer({}, fail())).toEqual({ someone: true });
    expect(accountsLookupFailedReducer({}, fail(503))).toEqual({
      someone: true,
    });
    expect(accountsLookupFailedReducer({}, fail(404))).toEqual({});
  });

  it('clears the flag when the lookup is retried', () => {
    const state = accountsLookupFailedReducer(
      { someone: true },
      { type: 'ACCOUNT_LOOKUP_REQUEST', acct: 'Someone' },
    );

    expect(state).toEqual({ someone: false });
  });
});
