import { clearScrollAnchors, saveScrollAnchor } from '../scroll_anchor';
import { peekSourceFor, registerTabPane } from '../tab_panes';

const paneElement = (withPosts: boolean) => {
  const element = document.createElement('div');
  const feed = document.createElement('div');
  feed.setAttribute('role', 'feed');
  element.appendChild(feed);

  if (withPosts) {
    const article = document.createElement('article');
    article.dataset.id = '1';
    feed.appendChild(article);
  }

  return element;
};

describe('tab pane registry', () => {
  const cleanups: (() => void)[] = [];

  const register = (...args: Parameters<typeof registerTabPane>) => {
    const cleanup = registerTabPane(...args);
    cleanups.push(cleanup);
    return cleanup;
  };

  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => {
      cleanup();
    });
    clearScrollAnchors();
  });

  it('offers a hidden pane with the position it wrote down', () => {
    const element = paneElement(true);
    saveScrollAnchor('key', { id: '1', offset: -20 });
    register('t', { element, isHidden: () => true, scrollKey: () => 'key' });

    expect(peekSourceFor('t')).toEqual({
      element,
      anchor: { id: '1', offset: -20 },
    });
  });

  it('has no anchor for a pane that was left at the top', () => {
    register('t', {
      element: paneElement(true),
      isHidden: () => true,
      scrollKey: () => 'nothing-saved',
    });

    expect(peekSourceFor('t')?.anchor).toBeNull();
  });

  it('does not offer the pane that is on screen', () => {
    register('t', {
      element: paneElement(true),
      isHidden: () => false,
      scrollKey: () => null,
    });

    expect(peekSourceFor('t')).toBeNull();
  });

  it('does not offer a pane that has drawn no posts yet', () => {
    register('t', {
      element: paneElement(false),
      isHidden: () => true,
      scrollKey: () => null,
    });

    expect(peekSourceFor('t')).toBeNull();
  });

  it('does not know panes that were never opened or were unregistered', () => {
    const cleanup = register('t', {
      element: paneElement(true),
      isHidden: () => true,
      scrollKey: () => null,
    });
    expect(peekSourceFor('other')).toBeNull();

    cleanup();

    expect(peekSourceFor('t')).toBeNull();
  });

  it('keeps a newer registration when an older one cleans up late', () => {
    const first = register('t', {
      element: paneElement(true),
      isHidden: () => true,
      scrollKey: () => null,
    });
    const second = paneElement(true);
    register('t', { element: second, isHidden: () => true, scrollKey: () => null });

    first();

    expect(peekSourceFor('t')?.element).toBe(second);
  });
});
