import type { TypographicReplacement } from '../typographic_replacements';
import {
  isHistoryUndo,
  isTypographicUndoKey,
  replaceTypedSequence,
  undoTypographicReplacement,
} from '../typographic_replacements';

const typeText = (text: string, initial = '') => {
  let value = initial;
  let last: TypographicReplacement | null = null;

  for (const character of text) {
    const next = value + character;
    const edit = replaceTypedSequence(value, next, next.length, last);

    value = edit ? edit.value : next;
    last = edit?.replacement ?? null;
  }

  return { value, last };
};

describe('replaceTypedSequence', () => {
  it.each([
    ['a--b', 'a—b'],
    ['a---b', 'a—b'],
    ['a -> b', 'a → b'],
    ['a <- b', 'a ← b'],
    ['wait...', 'wait…'],
    ['<<책>>', '《책》'],
    ['<-->', '←→'],
  ])('turns %j into %j', (typed, expected) => {
    expect(typeText(typed).value).toBe(expected);
  });

  it('keeps a long run of hyphens as a line of dashes', () => {
    expect(typeText('----------').value).toBe('———-');
  });

  it('does not swallow a hyphen after an em dash that was already there', () => {
    expect(typeText('-', '—').value).toBe('—-');
  });

  it('leaves URLs alone', () => {
    expect(typeText('https://a.com/x--y...').value).toBe(
      'https://a.com/x--y...',
    );
    expect(typeText('see www.a--b.com').value).toBe('see www.a--b.com');
  });

  it('replaces in the middle of the text at the caret', () => {
    const edit = replaceTypedSequence('a-z', 'a->z', 3, null);

    expect(edit).toMatchObject({ value: 'a→z', caret: 2 });
  });

  it('ignores pastes and deletions', () => {
    expect(replaceTypedSequence('', 'a--', 3, null)).toBeNull();
    expect(replaceTypedSequence('a---', 'a--', 3, null)).toBeNull();
  });
});

describe('undoTypographicReplacement', () => {
  it('restores what was typed when Backspace follows the replacement', () => {
    const { value, last } = typeText('a->');
    const edit = undoTypographicReplacement(
      value,
      value.length,
      value.length,
      last,
    );

    expect(edit).toMatchObject({ value: 'a->', caret: 3 });
  });

  it('restores all three hyphens of ---', () => {
    const { value, last } = typeText('---');

    expect(undoTypographicReplacement(value, 1, 1, last)?.value).toBe('---');
  });

  it('does nothing once the caret has moved away', () => {
    const { value, last } = typeText('a...');

    expect(undoTypographicReplacement(value, 0, 0, last)).toBeNull();
    expect(undoTypographicReplacement(value, 0, 2, last)).toBeNull();
  });
});

describe('isTypographicUndoKey', () => {
  const key = (k: string, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey', boolean>> = {}) => ({
    key: k,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ...mods,
  });

  it('takes Backspace, Ctrl+Z and Cmd+Z', () => {
    expect(isTypographicUndoKey(key('Backspace'))).toBe(true);
    expect(isTypographicUndoKey(key('z', { ctrlKey: true }))).toBe(true);
    expect(isTypographicUndoKey(key('Z', { metaKey: true }))).toBe(true);
  });

  it('leaves redo and plain z alone', () => {
    expect(isTypographicUndoKey(key('z', { ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isTypographicUndoKey(key('z'))).toBe(false);
    expect(isTypographicUndoKey(key('z', { ctrlKey: true, altKey: true }))).toBe(false);
  });
});

describe('isHistoryUndo', () => {
  it('matches only the undo input type', () => {
    expect(isHistoryUndo(new InputEvent('beforeinput', { inputType: 'historyUndo' }))).toBe(true);
    expect(isHistoryUndo(new InputEvent('beforeinput', { inputType: 'insertText' }))).toBe(false);
  });
});
