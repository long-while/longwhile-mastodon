const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'a',
  'span',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'del',
  's',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'img',
]);

const DROPPED_TAGS = new Set([
  'script',
  'style',
  'template',
  'noscript',
  'iframe',
  'frame',
  'object',
  'embed',
  'svg',
  'math',
  'link',
  'meta',
  'base',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'audio',
  'video',
  'source',
  'title',
  'head',
]);

const ALLOWED_CLASSES = new Set([
  'mention',
  'hashtag',
  'h-card',
  'u-url',
  'emojione',
  'custom-emoji',
  'quote-inline',
]);

const ALLOWED_STYLE_PROPERTIES = new Set([
  'color',
  'background-color',
  'text-align',
  'text-decoration',
  'font-weight',
  'font-style',
  'display',
]);

const ALLOWED_DISPLAY = new Set(['block', 'inline', 'inline-block']);
const SAFE_STYLE_VALUE = /^[#\w\s.,%()-]+$/;
const UNSAFE_STYLE_VALUE = /url\s*\(|expression|image-set|\\/i;

const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const SAFE_DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp|svg\+xml)[;,]/i;

export const sanitizeStyle = (style: string): string =>
  style
    .split(';')
    .map((declaration) => {
      const colon = declaration.indexOf(':');

      if (colon === -1) return null;

      const property = declaration.slice(0, colon).trim().toLowerCase();
      const value = declaration.slice(colon + 1).trim();

      if (!ALLOWED_STYLE_PROPERTIES.has(property)) return null;
      if (!SAFE_STYLE_VALUE.test(value) || UNSAFE_STYLE_VALUE.test(value)) {
        return null;
      }
      if (property === 'display' && !ALLOWED_DISPLAY.has(value.toLowerCase())) {
        return null;
      }

      return `${property}: ${value}`;
    })
    .filter((declaration): declaration is string => declaration !== null)
    .join('; ');

const baseUrl = () =>
  typeof window === 'undefined' ? 'https://localhost/' : window.location.href;

export const safeLinkUrl = (value: string | null): string | null => {
  if (!value) return null;

  try {
    const url = new URL(value, baseUrl());
    return SAFE_LINK_PROTOCOLS.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};

export const safeImageUrl = (value: string | null): string | null => {
  if (!value) return null;
  if (SAFE_DATA_IMAGE.test(value)) return value;

  try {
    const url = new URL(value, baseUrl());
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.href
      : null;
  } catch {
    return null;
  }
};

export interface SanitizeOptions {
  mentionLabel?: (href: string) => string | null;
  linkColor?: string;
  stripLeadingMentions?: boolean;
}

const isElement = (node: Node): node is Element =>
  node.nodeType === Node.ELEMENT_NODE;

const copyCommonAttributes = (from: Element, to: HTMLElement) => {
  const style = sanitizeStyle(from.getAttribute('style') ?? '');
  if (style) to.setAttribute('style', style);

  const classes = (from.getAttribute('class') ?? '')
    .split(/\s+/)
    .filter((name) => ALLOWED_CLASSES.has(name));
  if (classes.length > 0) to.setAttribute('class', classes.join(' '));
};

class ContentSanitizer {
  constructor(
    private doc: Document,
    private options: SanitizeOptions,
  ) {}

  children(from: Node, to: Node) {
    from.childNodes.forEach((child) => {
      this.node(child).forEach((built) => to.appendChild(built));
    });
  }

  node(node: Node): Node[] {
    if (node.nodeType === Node.TEXT_NODE) {
      return [this.doc.createTextNode(node.textContent ?? '')];
    }

    if (!isElement(node)) return [];

    const tag = node.localName;

    if (DROPPED_TAGS.has(tag)) return [];
    if (tag === 'span' && node.classList.contains('invisible')) return [];
    if (tag === 'a') return [this.link(node)];
    if (tag === 'img') return this.image(node);
    if (!ALLOWED_TAGS.has(tag)) return this.unwrap(node);

    const built = this.doc.createElement(tag);
    copyCommonAttributes(node, built);
    this.children(node, built);

    if (node.classList.contains('ellipsis')) {
      built.appendChild(this.doc.createTextNode('…'));
    }

    return [built];
  }

  unwrap(node: Element): Node[] {
    const fragment = this.doc.createDocumentFragment();
    this.children(node, fragment);
    return Array.from(fragment.childNodes);
  }

  link(node: Element): Node {
    const href = safeLinkUrl(node.getAttribute('href'));
    const isMention =
      node.classList.contains('mention') && !node.classList.contains('hashtag');
    const label =
      isMention && href ? (this.options.mentionLabel?.(href) ?? null) : null;

    if (label !== null) {
      const span = this.doc.createElement('span');
      span.setAttribute('class', 'mention');
      this.colorize(span);
      span.textContent = `@${label}`;
      return span;
    }

    const built = this.doc.createElement('a');
    copyCommonAttributes(node, built);
    if (href) {
      built.setAttribute('href', href);
      built.setAttribute('rel', 'noopener noreferrer nofollow');
      built.setAttribute('target', '_blank');
    }
    this.colorize(built);
    this.children(node, built);
    return built;
  }

  image(node: Element): Node[] {
    const src = safeImageUrl(node.getAttribute('src'));
    const alt = node.getAttribute('alt') ?? '';

    if (!src) return alt ? [this.doc.createTextNode(alt)] : [];

    const built = this.doc.createElement('img');
    copyCommonAttributes(node, built);
    built.setAttribute('src', src);
    built.setAttribute('alt', alt);

    const title = node.getAttribute('title');
    if (title) built.setAttribute('title', title);

    return [built];
  }

  colorize(element: HTMLElement) {
    const { linkColor } = this.options;
    if (!linkColor || element.style.color) return;

    element.style.color = linkColor;
    element.style.textDecoration = 'none';
  }
}

const isMentionNode = (node: Node): boolean => {
  if (!isElement(node)) return false;

  const link = node.localName === 'a' ? node : node.querySelector(':scope > a');
  const wrapped = node.localName === 'a' || node.classList.contains('h-card');

  return (
    wrapped &&
    !!link &&
    link.classList.contains('mention') &&
    !link.classList.contains('hashtag')
  );
};

const isBlank = (node: Node) =>
  node.nodeType === Node.TEXT_NODE && !node.textContent?.trim();

const stripLeadingMentions = (body: HTMLElement) => {
  const first = body.querySelector('p') ?? body;
  const leading: Node[] = [];

  for (const child of Array.from(first.childNodes)) {
    if (isMentionNode(child)) leading.push(child);
    else if (isBlank(child) || child.nodeName === 'BR') leading.push(child);
    else break;
  }

  if (!leading.some(isMentionNode)) return;

  const removed = leading.map((node) => first.removeChild(node));
  const next = first.firstChild;

  if (next?.nodeType === Node.TEXT_NODE) {
    next.textContent = (next.textContent ?? '').replace(/^\s+/, '');
  }

  if (body.textContent?.trim() || body.querySelector('img')) {
    if (
      first !== body &&
      !first.textContent?.trim() &&
      !first.querySelector('img')
    ) {
      first.remove();
    }
    return;
  }

  removed.forEach((node) => first.appendChild(node));
};

export const sanitizeToFragment = (
  html: string,
  doc: Document,
  options: SanitizeOptions = {},
): DocumentFragment => {
  const source = new DOMParser().parseFromString(
    `<!DOCTYPE html><body>${html}</body>`,
    'text/html',
  );
  const fragment = doc.createDocumentFragment();

  if (options.stripLeadingMentions) stripLeadingMentions(source.body);

  new ContentSanitizer(doc, options).children(source.body, fragment);

  return fragment;
};

export const sanitizeContentHtml = (
  html: string,
  options: SanitizeOptions = {},
): string => {
  const container = document.createElement('div');
  container.appendChild(sanitizeToFragment(html, document, options));
  return container.innerHTML;
};
