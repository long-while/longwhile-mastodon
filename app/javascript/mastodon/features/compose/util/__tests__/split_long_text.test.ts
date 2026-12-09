import {
  MAX_SPLIT_PARTS,
  measureStatusText,
  planComposeSplit,
  splitLongText,
} from '../split_long_text';

const fixed = (limit: number) => ({ limitFor: () => limit });

const sentence = (n: number) => `문장 ${n} 은 여기서 끝난다.`;

describe('splitLongText', () => {
  it('keeps a text that fits as a single part', () => {
    expect(splitLongText('짧은 글', fixed(10))).toEqual(['짧은 글']);
  });

  it('prefers a paragraph break over a later line or sentence break', () => {
    const text = `${'가'.repeat(30)}\n\n${'나'.repeat(10)}. ${'다'.repeat(30)}`;

    expect(splitLongText(text, fixed(50))).toEqual([
      '가'.repeat(30),
      `${'나'.repeat(10)}. ${'다'.repeat(30)}`,
    ]);
  });

  it('falls back to a sentence end, then to a space', () => {
    const text = Array.from({ length: 12 }, (_, i) => sentence(i)).join(' ');
    const parts = splitLongText(text, fixed(60));

    expect(parts).not.toBeNull();
    parts?.slice(0, -1).forEach((part) => {
      expect(part.endsWith('.')).toBe(true);
    });
  });

  it('never produces a part over its limit and loses no text', () => {
    const text = Array.from(
      { length: 25 },
      (_, i) => `${sentence(i)}${i % 7 === 0 ? '\n\n' : ' '}😀👩‍👩‍👧`,
    ).join('');
    const parts = splitLongText(text, fixed(90));

    expect(parts).not.toBeNull();
    parts?.forEach((part) => {
      expect(measureStatusText(part)).toBeLessThanOrEqual(90);
    });
    expect(parts?.join('').replace(/\s/g, '')).toBe(text.replace(/\s/g, ''));
  });

  it('cuts a text with no breaks at the limit without splitting graphemes', () => {
    const parts = splitLongText('👩‍👩‍👧'.repeat(25), fixed(10));

    expect(parts).toEqual(['👩‍👩‍👧'.repeat(10), '👩‍👩‍👧'.repeat(10), '👩‍👩‍👧'.repeat(5)]);
  });

  it('moves a cut that would fall inside a link to before the link', () => {
    const link = 'https://example.com/a/very/long/path';
    const text = `${'가 '.repeat(20)}${link} 끝`;
    const parts = splitLongText(text, fixed(50));

    expect(parts?.some((part) => part.includes(link))).toBe(true);
  });

  it('counts a link as 23 characters like the server', () => {
    const link = `https://example.com/${'x'.repeat(200)}`;

    expect(splitLongText(`앞 ${link} 뒤`, fixed(30))).toEqual([
      `앞 ${link} 뒤`,
    ]);
  });

  it('gives up when it would need more than the maximum number of parts', () => {
    const text = '가 '.repeat(MAX_SPLIT_PARTS * 10 + 5);

    expect(splitLongText(text, fixed(20))).toBeNull();
  });

  it('uses a different limit for the first part', () => {
    const text = '가 '.repeat(30).trim();
    const parts = splitLongText(text, {
      limitFor: (index) => (index === 0 ? 10 : 60),
    });

    expect(measureStatusText(parts?.[0] ?? '')).toBeLessThanOrEqual(10);
    expect(parts).toHaveLength(2);
  });
});

describe('planComposeSplit', () => {
  const input = {
    text: '',
    replyPrefix: '',
    spoilerText: '',
    maxChars: 30,
  };

  it('does not split a post within the limit', () => {
    expect(planComposeSplit({ ...input, text: '가'.repeat(30) })).toBe(
      undefined,
    );
  });

  it('counts reply mentions against the first part only', () => {
    const text = '가 '.repeat(25).trim();
    const parts = planComposeSplit({
      ...input,
      text,
      replyPrefix: '@alice @bob ',
    });

    expect(parts).not.toBeNull();
    expect(measureStatusText(`@alice @bob ${parts?.[0]}`)).toBeLessThanOrEqual(
      30,
    );
    expect(measureStatusText(parts?.[1] ?? '')).toBeLessThanOrEqual(30);
  });

  it('counts the content warning against every part', () => {
    const parts = planComposeSplit({
      ...input,
      text: '가 '.repeat(25).trim(),
      spoilerText: '스포일러주의',
    });

    parts?.forEach((part) => {
      expect(measureStatusText(part)).toBeLessThanOrEqual(24);
    });
  });

  it('does not split a direct message', () => {
    const text = '가 '.repeat(25).trim();

    expect(
      planComposeSplit({ ...input, text, visibility: 'direct' }),
    ).toBeNull();
    expect(
      planComposeSplit({ ...input, text: '가', visibility: 'direct' }),
    ).toBeUndefined();
    expect(
      planComposeSplit({ ...input, text, visibility: 'private' }),
    ).not.toBeNull();
  });

  it('returns null when the text cannot be split within the maximum', () => {
    expect(
      planComposeSplit({ ...input, text: '가 '.repeat(400), maxChars: 30 }),
    ).toBeNull();
  });
});
