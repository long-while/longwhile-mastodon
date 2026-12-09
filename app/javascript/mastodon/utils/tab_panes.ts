import type { ScrollAnchor } from 'mastodon/utils/scroll_anchor';
import { getScrollAnchor } from 'mastodon/utils/scroll_anchor';

export interface TabPaneEntry {
  element: HTMLElement;
  isHidden: () => boolean;
  scrollKey: () => string | null;
}

export interface TabPeekSource {
  element: HTMLElement;
  anchor: ScrollAnchor | null;
}

const panes = new Map<string, TabPaneEntry>();

export const registerTabPane = (id: string, entry: TabPaneEntry): (() => void) => {
  panes.set(id, entry);

  return () => {
    if (panes.get(id) === entry) panes.delete(id);
  };
};

export const peekSourceFor = (id: string): TabPeekSource | null => {
  const pane = panes.get(id);
  if (!pane?.isHidden()) return null;
  if (!pane.element.querySelector('[role="feed"] > [data-id]')) return null;

  const key = pane.scrollKey();
  const anchor = key === null ? undefined : getScrollAnchor(key);

  return { element: pane.element, anchor: anchor ?? null };
};
