import { unescape } from 'lodash';

const LINE = '';
const PARAGRAPH = '';

const PARAGRAPH_TAGS = new Set(['p', 'blockquote', 'pre', 'ul', 'ol']);
const LINE_TAGS = new Set(['div', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const BLOCK_STYLE = /\bstyle\s*=\s*(["'])[^"']*display\s*:\s*block/i;
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;

const markBoundaries = (html) => {
  const openSpans = [];

  return html.replace(TAG, (_match, closing, rawName, attributes) => {
    const name = rawName.toLowerCase();

    if (name === 'br') return '\n';
    if (PARAGRAPH_TAGS.has(name)) return PARAGRAPH;
    if (LINE_TAGS.has(name)) return LINE;
    if (name !== 'span') return '';

    if (closing) return openSpans.pop() ? LINE : '';

    const isBlock = BLOCK_STYLE.test(attributes);
    openSpans.push(isBlock);
    return isBlock ? LINE : '';
  });
};

const BOUNDARY_RUN = /[]+/g;

const collapseBoundaries = (text) =>
  text
    .replace(BOUNDARY_RUN, (run, offset) => {
      const atEdge = offset === 0 || offset + run.length === text.length;
      if (atEdge) return '';

      return run.includes(PARAGRAPH) ? '\n\n' : '\n';
    });

export const htmlToPlainText = (html) => {
  if (!html) return '';

  const text = collapseBoundaries(markBoundaries(html));

  return unescape(text.replace(/&nbsp;/g, ' ')).trim();
};
