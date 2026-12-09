import { countableText } from './counter';
import { graphemeLength } from './grapheme_length';

export const MAX_SPLIT_PARTS = 10;

export const measureStatusText = (text: string): number =>
  graphemeLength(countableText(text) as string);

let segmenter: Intl.Segmenter | null | undefined;

const graphemeBoundaries = (text: string): number[] => {
  if (segmenter === undefined) {
    segmenter =
      typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
        ? new Intl.Segmenter('ko', { granularity: 'grapheme' })
        : null;
  }

  const ends: number[] = [];

  if (segmenter) {
    for (const { index, segment } of segmenter.segment(text)) {
      ends.push(index + segment.length);
    }
    return ends;
  }

  let offset = 0;
  for (const char of Array.from(text)) {
    offset += char.length;
    ends.push(offset);
  }
  return ends;
};

const longestFittingEnd = (
  text: string,
  limit: number,
  measure: (text: string) => number,
): number => {
  const ends = graphemeBoundaries(text);
  let low = 0;
  let high = ends.length - 1;
  let best = 0;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const end = ends[mid] ?? 0;

    if (measure(text.slice(0, end)) <= limit) {
      best = end;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return best;
};

const BREAK_PATTERNS: RegExp[] = [
  /\n[ \t]*\n/g,
  /\n/g,
  /[.!?。！？…~]+["'”’)\]」』]*[ \t]+/g,
  /[ \t]+/g,
];

const lastBreakEnd = (
  window: string,
  pattern: RegExp,
  minimum: number,
): number | null => {
  let found: number | null = null;

  for (const match of window.matchAll(pattern)) {
    const end = match.index + match[0].length;
    if (end >= minimum) found = end;
  }

  return found;
};

const URL_PATTERN = /https?:\/\/\S+/g;

const avoidUrlSplit = (text: string, cut: number, minimum: number): number => {
  for (const match of text.matchAll(URL_PATTERN)) {
    const start = match.index;
    const end = start + match[0].length;

    if (start < cut && cut < end) return start >= minimum ? start : cut;
  }

  return cut;
};

const chooseCut = (text: string, fitEnd: number): number => {
  const window = text.slice(0, fitEnd);
  const minimum = Math.floor(fitEnd / 2);

  for (const pattern of BREAK_PATTERNS) {
    const end = lastBreakEnd(window, pattern, minimum);
    if (end !== null && end > 0) return avoidUrlSplit(text, end, minimum);
  }

  return avoidUrlSplit(text, fitEnd, minimum);
};

export interface SplitOptions {
  limitFor: (index: number) => number;
  measure?: (text: string) => number;
  maxParts?: number;
}

export const splitLongText = (
  text: string,
  {
    limitFor,
    measure = measureStatusText,
    maxParts = MAX_SPLIT_PARTS,
  }: SplitOptions,
): string[] | null => {
  const parts: string[] = [];
  let rest = text.trim();

  while (rest.length > 0) {
    if (parts.length >= maxParts) return null;

    const limit = limitFor(parts.length);
    if (limit <= 0) return null;

    if (measure(rest) <= limit) {
      parts.push(rest);
      break;
    }

    const fitEnd = longestFittingEnd(rest, limit, measure);
    if (fitEnd === 0) return null;

    const cut = chooseCut(rest, fitEnd) || fitEnd;
    parts.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }

  return parts;
};

export interface ComposeSplitInput {
  text: string;
  replyPrefix: string;
  spoilerText: string;
  maxChars: number;
  visibility?: string;
}

export const planComposeSplit = ({
  text,
  replyPrefix,
  spoilerText,
  maxChars,
  visibility,
}: ComposeSplitInput): string[] | null | undefined => {
  const base = maxChars - graphemeLength(spoilerText);

  if (measureStatusText(replyPrefix + text) <= base) return undefined;
  if (visibility === 'direct') return null;

  const prefixLength = measureStatusText(replyPrefix);
  const parts = splitLongText(text, {
    limitFor: (index) => (index === 0 ? base - prefixLength : base),
  });

  return parts && parts.length > 1 ? parts : null;
};
