export const HIGHLIGHT_CLASS_NAME = 'status-search__highlight';

const foldCase = (text: string) => {
  let folded = '';

  for (const unit of text.split('')) {
    const lower = unit.toLowerCase();
    folded += lower.length === unit.length ? lower : unit;
  }

  return folded;
};

const collectTextNodes = (root: Node) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    nodes.push(node as Text);
  }

  return nodes;
};

const findMatches = (haystack: string, needle: string) => {
  const ranges: [number, number][] = [];

  for (
    let index = haystack.indexOf(needle);
    index !== -1;
    index = haystack.indexOf(needle, index + needle.length)
  ) {
    ranges.push([index, index + needle.length]);
  }

  return ranges;
};

const wrapRange = (node: Text, start: number, end: number) => {
  const target = start > 0 ? node.splitText(start) : node;
  target.splitText(end - start);

  const mark = document.createElement('mark');
  mark.className = HIGHLIGHT_CLASS_NAME;
  target.replaceWith(mark);
  mark.appendChild(target);
};

const highlightNode = (
  node: Text,
  nodeStart: number,
  ranges: [number, number][],
) => {
  const nodeEnd = nodeStart + node.data.length;
  const local = ranges
    .filter(([start, end]) => start < nodeEnd && end > nodeStart)
    .map(([start, end]): [number, number] => [
      Math.max(start, nodeStart) - nodeStart,
      Math.min(end, nodeEnd) - nodeStart,
    ]);

  for (const [start, end] of local.reverse()) {
    wrapRange(node, start, end);
  }
};

export const highlightHtml = (html: string, query: string | null): string => {
  const needle = foldCase(query?.trim() ?? '');

  if (!needle || !html) return html;

  const template = document.createElement('template');
  template.innerHTML = html;

  const nodes = collectTextNodes(template.content);
  const haystack = foldCase(nodes.map((node) => node.data).join(''));
  const ranges = findMatches(haystack, needle);

  if (ranges.length === 0) return html;

  let offset = 0;

  for (const node of nodes) {
    const length = node.data.length;
    highlightNode(node, offset, ranges);
    offset += length;
  }

  return template.innerHTML;
};
