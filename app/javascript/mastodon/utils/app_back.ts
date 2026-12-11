import type { History } from 'history';

import { backFallbackPath } from 'mastodon/utils/bottom_bar_routes';

type BackKind = 'button' | 'swipe';

let pending: { kind: BackKind; at: number } | null = null;

const MARK_TTL_MS = 1000;

const isFresh = (mark: typeof pending) =>
  mark !== null && Date.now() - mark.at <= MARK_TTL_MS;

export const markAppBack = (kind: BackKind) => {
  if (isFresh(pending)) return;
  pending = { kind, at: Date.now() };
};

export const takeAppBack = (): BackKind | null => {
  const mark = pending;
  pending = null;
  return mark && isFresh(mark) ? mark.kind : null;
};

interface AppLocationState {
  fromMastodon?: boolean;
}

export const goBackInApp = (
  history: History<AppLocationState | null | undefined>,
  kind: BackKind = 'button',
) => {
  markAppBack(kind);
  if (history.location.state?.fromMastodon) {
    history.goBack();
    return;
  }

  history.push(backFallbackPath(history.location.pathname));
};
