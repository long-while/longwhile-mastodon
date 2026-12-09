import { browserHistory } from '../router';

describe('browserHistory', () => {
  afterEach(() => {
    browserHistory.replace('/');
  });

  it('splits the query and hash out of a string path on push', () => {
    browserHistory.push('/follow_cleanup?tab=following_only#top');

    expect(browserHistory.location.pathname).toBe('/follow_cleanup');
    expect(browserHistory.location.search).toBe('?tab=following_only');
    expect(browserHistory.location.hash).toBe('#top');
    expect(browserHistory.location.state).toMatchObject({ fromMastodon: true });
  });

  it('splits the query out of a string path on replace', () => {
    browserHistory.replace('/search?q=hello');

    expect(browserHistory.location.pathname).toBe('/search');
    expect(browserHistory.location.search).toBe('?q=hello');
  });

  it('keeps location objects as they are', () => {
    browserHistory.push({ pathname: '/follow_cleanup', search: '?tab=mutual' });

    expect(browserHistory.location.pathname).toBe('/follow_cleanup');
    expect(browserHistory.location.search).toBe('?tab=mutual');
  });
});
