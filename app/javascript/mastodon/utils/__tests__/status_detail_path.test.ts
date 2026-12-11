import { isStatusDetailPath } from '../status_detail_path';

describe('isStatusDetailPath', () => {
  it.each([
    '/@alice/109876543210',
    '/@alice@remote.example/109876543210',
    '/statuses/109876543210',
  ])('matches %s', (path) => {
    expect(isStatusDetailPath(path)).toBe(true);
  });

  it.each([
    '/@alice',
    '/@alice/favourites',
    '/@alice/with_replies',
    '/home',
    '/@alice/109876543210/reblogs',
    undefined,
  ])('does not match %s', (path) => {
    expect(isStatusDetailPath(path)).toBe(false);
  });
});
