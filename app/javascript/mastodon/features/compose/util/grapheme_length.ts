import { length as codePointLength } from 'stringz';

let segmenter: Intl.Segmenter | null | undefined;

const getSegmenter = () => {
  if (segmenter !== undefined) return segmenter;

  segmenter =
    typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
      ? new Intl.Segmenter('ko', { granularity: 'grapheme' })
      : null;

  return segmenter;
};

// eslint-disable-next-line no-control-regex
const PLAIN_ASCII = /^[\x00-\x0c\x0e-\x7f]*$/;

export const graphemeLength = (text: string): number => {
  if (PLAIN_ASCII.test(text)) return text.length;

  const current = getSegmenter();
  if (!current) return codePointLength(text);

  let count = 0;
  const segments = current.segment(text)[Symbol.iterator]();
  while (!segments.next().done) count += 1;

  return count;
};

export const truncateGraphemes = (text: string, max: number): string => {
  if (graphemeLength(text) <= max) return text;

  const current = getSegmenter();
  if (!current) return Array.from(text).slice(0, max).join('');

  let result = '';
  let count = 0;
  for (const { segment } of current.segment(text)) {
    if (count === max) break;
    result += segment;
    count += 1;
  }

  return result;
};
