import { describe, expect, it } from 'vitest';

import { countableText } from '../counter';
import { graphemeLength, truncateGraphemes } from '../grapheme_length';

const count = (text: string) => graphemeLength(countableText(text) as string);

describe('countableText mentions (Account::MENTION_RE)', () => {
  it('shortens a remote mention to the username', () => {
    expect(countableText('@alice@example.com hi')).toBe('@alice hi');
  });

  it('does not treat a mention glued to a Hangul word as a mention', () => {
    expect(count('가@alice@example.com')).toBe(19);
  });

  it('accepts a Unicode domain like the server does', () => {
    expect(countableText('@u@한국.kr')).toBe('@u');
    expect(count('hi @u@한국.kr')).toBe(5);
  });

  it('keeps a mention that is followed by another at sign or ://', () => {
    expect(countableText('@alice@example.com@x')).toBe('@alice@example.com@x');
    expect(countableText('@alice@example.com://x')).toBe(
      '@alice@example.com://x',
    );
  });

  it('keeps a mention after = or /', () => {
    expect(countableText('a=@bob@example.com')).toBe('a=@bob@example.com');
    expect(countableText('a/@bob@example.com')).toBe('a/@bob@example.com');
  });

  it('shortens after punctuation and line starts', () => {
    expect(countableText('(@bob@example.com)')).toBe('(@bob)');
    expect(countableText('x\n@bob@ex.co')).toBe('x\n@bob');
  });

  it('ignores an over-long domain', () => {
    const domain = `${'a'.repeat(250)}.com`;

    expect(countableText(`@bob@${domain}`)).toBe(`@bob@${domain}`);
  });

  it('still replaces links with 23 characters', () => {
    expect(count('https://example.com/a/very/long/path/that/goes/on')).toBe(23);
  });
});

describe('graphemeLength (each_grapheme_cluster)', () => {
  it('counts decomposed (NFD) Hangul as one letter per syllable', () => {
    expect(graphemeLength('한국어'.normalize('NFD'))).toBe(3);
  });

  it('counts a ZWJ family emoji and a flag as one each', () => {
    expect(graphemeLength('👨‍👩‍👧‍👦')).toBe(1);
    expect(graphemeLength('🇰🇷')).toBe(1);
    expect(graphemeLength('👍🏽')).toBe(1);
  });

  it('counts plain text by characters', () => {
    expect(graphemeLength('abc 가나다')).toBe(7);
    expect(graphemeLength('')).toBe(0);
  });
});

describe('truncateGraphemes (poll options)', () => {
  it('lets 50 emoji through where UTF-16 maxLength stopped at 25', () => {
    const fifty = '😀'.repeat(50);

    expect(truncateGraphemes(fifty, 50)).toBe(fifty);
    expect(truncateGraphemes(`${fifty}😀`, 50)).toBe(fifty);
  });

  it('never splits a cluster', () => {
    expect(truncateGraphemes('가👨‍👩‍👧‍👦나', 2)).toBe('가👨‍👩‍👧‍👦');
  });
});
