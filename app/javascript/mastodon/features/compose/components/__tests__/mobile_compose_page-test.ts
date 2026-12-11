import { createIntl } from 'react-intl';

import {
  composeSheetTitle,
  isKeyboardShown,
  translateYOf,
} from '../mobile_compose_page';

const intl = createIntl({ locale: 'en', messages: {} });

describe('composeSheetTitle', () => {
  it('names a new post, an edit and a scheduled edit', () => {
    expect(composeSheetTitle(intl, { mode: 'new', replyName: null })).toBe(
      'New post',
    );
    expect(composeSheetTitle(intl, { mode: 'edit', replyName: null })).toBe(
      'Edit post',
    );
    expect(
      composeSheetTitle(intl, { mode: 'edit_scheduled', replyName: null }),
    ).toBe('Edit scheduled post');
  });

  it('names who is being replied to', () => {
    expect(composeSheetTitle(intl, { mode: 'reply', replyName: 'Hank' })).toBe(
      'Reply to Hank',
    );
  });

  it('falls back to a new post title until the replied-to account loads', () => {
    expect(composeSheetTitle(intl, { mode: 'reply', replyName: null })).toBe(
      'New post',
    );
  });
});

describe('isKeyboardShown', () => {
  it('only counts a large drop in the visual viewport as the keyboard', () => {
    expect(isKeyboardShown(844, 844)).toBe(false);
    expect(isKeyboardShown(844, 780)).toBe(false);
    expect(isKeyboardShown(844, 508)).toBe(true);
  });
});

describe('translateYOf', () => {
  it('reads the vertical offset of a computed transform', () => {
    expect(translateYOf('none')).toBe(0);
    expect(translateYOf('matrix(1, 0, 0, 1, 0, -128.5)')).toBe(-128.5);
    expect(
      translateYOf('matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -42, 0, 1)'),
    ).toBe(-42);
  });
});
