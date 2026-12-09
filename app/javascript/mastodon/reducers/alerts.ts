import { createReducer } from '@reduxjs/toolkit';

import { showAlert, dismissAlert, clearAlerts } from 'mastodon/actions/alerts';
import type { Alert, TranslatableString } from 'mastodon/models/alert';

const initialState: Alert[] = [];

let id = 0;

const MAX_ALERTS = 3;

const textKey = (text: TranslatableString | undefined) => {
  if (text === undefined) return '';
  if (typeof text === 'string') return `text:${text}`;

  return `id:${typeof text.id === 'string' ? text.id : JSON.stringify(text)}`;
};

const isSameAlert = (a: Omit<Alert, 'key'>, b: Omit<Alert, 'key'>) =>
  textKey(a.title) === textKey(b.title) &&
  textKey(a.message) === textKey(b.message);

export const alertsReducer = createReducer(initialState, (builder) => {
  builder
    .addCase(showAlert, (state, { payload }) => {
      const others = state.filter((item) => !isSameAlert(item, payload));

      others.push({
        key: id++,
        ...payload,
      });

      return others.slice(-MAX_ALERTS);
    })
    .addCase(dismissAlert, (state, { payload: { key } }) => {
      return state.filter((item) => item.key !== key);
    })
    .addCase(clearAlerts, () => {
      return [];
    });
});
