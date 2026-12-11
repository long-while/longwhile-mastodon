import { createMemoryHistory } from 'history';

import { goBackInApp, markAppBack, takeAppBack } from '../app_back';

describe('app back marker', () => {
  beforeEach(() => {
    takeAppBack();
  });

  it('is read once', () => {
    markAppBack('button');
    expect(takeAppBack()).toBe('button');
    expect(takeAppBack()).toBeNull();
  });

  it('keeps a fresh swipe mark when the button it presses marks again', () => {
    markAppBack('swipe');
    markAppBack('button');
    expect(takeAppBack()).toBe('swipe');
  });

  it('goes back in history when the entry came from the app, else to the parent screen', () => {
    const history = createMemoryHistory<{ fromMastodon?: boolean } | null | undefined>();
    history.push('/home');
    history.push('/bookmarks/12', { fromMastodon: true });
    goBackInApp(history);
    expect(history.location.pathname).toBe('/home');
    expect(takeAppBack()).toBe('button');

    history.replace('/bookmarks/12');
    goBackInApp(history);
    expect(history.location.pathname).toBe('/bookmarks');
  });
});
