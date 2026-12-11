import { useCallback } from 'react';

import { useParams } from 'react-router';

import { lookupAccount } from 'mastodon/actions/accounts';
import { normalizeForLookup } from 'mastodon/reducers/accounts_map';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

interface Params {
  acct?: string;
  id?: string;
}

export const useAccountLookupError = (): (() => void) | null => {
  const { acct, id } = useParams<Params>();
  const dispatch = useAppDispatch();
  const failed = useAppSelector((state) => {
    if (id || !acct) return false;
    const key = normalizeForLookup(acct);
    return !!state.accounts_lookup_failed[key] && !state.accounts_map[key];
  });

  const retry = useCallback(() => {
    if (acct) {
      dispatch(lookupAccount(acct));
    }
  }, [acct, dispatch]);

  return failed ? retry : null;
};
