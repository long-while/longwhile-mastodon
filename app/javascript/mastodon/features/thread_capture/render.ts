import type { AliasTable } from './anonymize';
import type { CaptureMedia, CapturePost } from './model';
import { sanitizeToFragment } from './sanitize';

export const CAPTURE_WIDTH = 600;
const SIDE_PADDING = 20;
const AVATAR_SIZE = 44;
const AVATAR_GAP = 12;
const POST_GAP = 12;
const LINE_GAP = 4;
export const CAPTURE_CONTENT_WIDTH =
  CAPTURE_WIDTH - SIDE_PADDING * 2 - AVATAR_SIZE - AVATAR_GAP;

export const CAPTURE_FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", "Noto Sans CJK KR", "Segoe UI", Roboto, sans-serif';

export interface CaptureTheme {
  background: string;
  text: string;
  dim: string;
  border: string;
  link: string;
  threadLine: string;
  surface: string;
}

export interface CaptureOptions {
  includeMedia: boolean;
  anonymize: boolean;
  showTime: boolean;
}

export interface CaptureLabels {
  contentHidden: string;
  sensitiveMedia: string;
  audio: string;
  attachment: string;
  mediaOmitted: (count: number) => string;
}

export interface BuildCaptureInput {
  posts: readonly CapturePost[];
  options: CaptureOptions;
  theme: CaptureTheme;
  labels: CaptureLabels;
  aliases: AliasTable;
  footer?: string;
  doc?: Document;
  fontFamily?: string;
}

type Styles = Partial<Record<string, string>>;

const FALLBACK_THEME: CaptureTheme = {
  background: '#ffffff',
  text: '#0f1419',
  dim: '#536471',
  border: '#eff3f4',
  link: '#1d9bf0',
  threadLine: '#cfd9de',
  surface: '#f7f9f9',
};

const readVariable = (style: CSSStyleDeclaration, name: string) =>
  style.getPropertyValue(name).trim();

export const readCaptureTheme = (
  element: Element = document.body,
): CaptureTheme => {
  const style = getComputedStyle(element);
  const pick = (names: string[], fallback: string) =>
    names.map((name) => readVariable(style, name)).find(Boolean) ?? fallback;

  const background = pick(
    ['--color-bg'],
    style.backgroundColor || FALLBACK_THEME.background,
  );
  const text = pick(['--color-fg'], style.color || FALLBACK_THEME.text);

  return {
    background,
    text,
    dim: pick(
      ['--color-brand-longwhile-dim', '--color-dim'],
      FALLBACK_THEME.dim,
    ),
    border: pick(['--color-border'], FALLBACK_THEME.border),
    link: pick(
      ['--color-brand-longwhile-links', '--color-link'],
      FALLBACK_THEME.link,
    ),
    threadLine: pick(['--color-thread-line'], FALLBACK_THEME.threadLine),
    surface: pick(['--color-mud'], FALLBACK_THEME.surface),
  };
};

const formatTime = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
};

class CaptureBuilder {
  private doc: Document;

  constructor(private input: BuildCaptureInput) {
    this.doc = input.doc ?? document;
  }

  el(tag: string, styles: Styles = {}, text?: string): HTMLElement {
    const element = this.doc.createElement(tag);
    Object.entries(styles).forEach(([property, value]) => {
      if (value !== undefined) element.style.setProperty(property, value);
    });
    if (text !== undefined) element.textContent = text;
    return element;
  }

  build(): HTMLElement {
    const { theme, posts, footer } = this.input;
    const root = this.el('div', {
      width: `${CAPTURE_WIDTH}px`,
      'box-sizing': 'border-box',
      padding: '8px 0 16px',
      background: theme.background,
      color: theme.text,
      'font-family': this.input.fontFamily ?? CAPTURE_FONT_FAMILY,
      'font-size': '15px',
      'line-height': '1.45',
      'font-weight': '500',
      'text-align': 'left',
      'word-break': 'normal',
      'line-break': 'strict',
      'overflow-wrap': 'anywhere',
      '--color-brand-longwhile-links': theme.link,
    });
    root.setAttribute('lang', 'ko');

    posts.forEach((post, index) => {
      const next = posts[index + 1];
      const previous = index > 0 ? posts[index - 1] : undefined;
      root.appendChild(
        this.post(post, {
          connectsDown: next?.inReplyToId === post.id,
          separated: !!previous && post.inReplyToId !== previous.id,
        }),
      );
    });

    if (footer) {
      root.appendChild(
        this.el(
          'div',
          {
            padding: `12px ${SIDE_PADDING}px 0`,
            color: theme.dim,
            'font-size': '13px',
            'text-align': 'right',
          },
          footer,
        ),
      );
    }

    return root;
  }

  post(
    post: CapturePost,
    { connectsDown, separated }: { connectsDown: boolean; separated: boolean },
  ): HTMLElement {
    const { theme } = this.input;
    const item = this.el('div', {
      display: 'flex',
      gap: `${AVATAR_GAP}px`,
      padding: `${POST_GAP}px ${SIDE_PADDING}px 0`,
      'border-top': separated ? `1px solid ${theme.border}` : undefined,
    });
    item.dataset.capturePost = post.id;

    const rail = this.el('div', {
      display: 'flex',
      'flex-direction': 'column',
      'align-items': 'center',
      width: `${AVATAR_SIZE}px`,
      'flex-shrink': '0',
    });
    rail.appendChild(this.avatar(post));
    if (connectsDown) {
      rail.appendChild(
        this.el('div', {
          width: '2px',
          'flex-grow': '1',
          'margin-top': `${LINE_GAP}px`,
          'margin-bottom': `-${POST_GAP - LINE_GAP}px`,
          background: theme.threadLine,
        }),
      );
    }

    const body = this.el('div', {
      flex: '1',
      'min-width': '0',
      'padding-bottom': `${POST_GAP}px`,
    });
    body.appendChild(this.header(post));
    this.appendBody(body, post);

    item.append(rail, body);
    return item;
  }

  avatar(post: CapturePost): HTMLElement {
    const { options, aliases, theme } = this.input;
    const shape: Styles = {
      width: `${AVATAR_SIZE}px`,
      height: `${AVATAR_SIZE}px`,
      'border-radius': '50%',
      'flex-shrink': '0',
    };

    if (options.anonymize || !post.account.avatarUrl) {
      const label = options.anonymize
        ? aliases.labelFor(post.account.id)
        : post.account.username.slice(0, 1).toUpperCase();
      return this.el(
        'div',
        {
          ...shape,
          display: 'flex',
          'align-items': 'center',
          'justify-content': 'center',
          background: '#8b98a5',
          color: '#ffffff',
          'font-weight': '800',
          'font-size': '17px',
        },
        label,
      );
    }

    const image = this.el('img', {
      ...shape,
      display: 'block',
      'object-fit': 'cover',
      background: theme.surface,
    }) as HTMLImageElement;
    image.setAttribute('src', post.account.avatarUrl);
    image.setAttribute('alt', '');
    return image;
  }

  header(post: CapturePost): HTMLElement {
    const { options, aliases, theme } = this.input;
    const line = this.el('div', {
      display: 'flex',
      'flex-wrap': 'wrap',
      'align-items': 'baseline',
      gap: '0 6px',
      'margin-bottom': '2px',
    });

    const name = this.el('span', { 'font-weight': '800' });
    if (options.anonymize) {
      name.textContent = aliases.labelFor(post.account.id);
    } else {
      name.appendChild(this.richText(post.account.displayNameHtml));
    }
    line.appendChild(name);

    if (!options.anonymize && post.account.acct) {
      line.appendChild(
        this.el('span', { color: theme.dim }, `@${post.account.acct}`),
      );
    }

    if (options.showTime) {
      const time = formatTime(post.createdAt);
      if (time) {
        line.appendChild(
          this.el(
            'span',
            { color: theme.dim, 'font-size': '13px' },
            `· ${time}`,
          ),
        );
      }
    }

    return line;
  }

  appendBody(body: HTMLElement, post: CapturePost) {
    const { theme, labels, options } = this.input;

    if (post.spoilerHtml) {
      const warning = this.el('div', {
        padding: '8px 12px',
        margin: '4px 0 8px',
        'border-radius': '8px',
        background: theme.surface,
        'font-weight': '600',
      });
      warning.appendChild(this.richText(post.spoilerHtml));
      body.appendChild(warning);
    }

    if (post.contentHidden) {
      body.appendChild(
        this.el('div', { color: theme.dim }, labels.contentHidden),
      );
      return;
    }

    const content = this.el('div');
    content.appendChild(
      this.richText(post.contentHtml, true, post.inReplyToId !== null),
    );
    body.appendChild(content);

    if (post.poll) body.appendChild(this.poll(post.poll));

    if (post.media.length === 0) return;

    if (options.includeMedia) {
      body.appendChild(this.media(post));
    } else {
      body.appendChild(
        this.el(
          'div',
          { color: theme.dim, 'margin-top': '6px', 'font-size': '13px' },
          labels.mediaOmitted(post.media.length),
        ),
      );
    }
  }

  richText(html: string, block = false, isReply = false): DocumentFragment {
    const { aliases, options, theme } = this.input;
    const fragment = sanitizeToFragment(html, this.doc, {
      linkColor: theme.link,
      stripLeadingMentions: isReply,
      mentionLabel: options.anonymize
        ? (href) => aliases.labelFor(href)
        : undefined,
    });

    fragment.querySelectorAll('img').forEach((image) => {
      image.style.setProperty('width', '1.2em');
      image.style.setProperty('height', '1.2em');
      image.style.setProperty('vertical-align', '-0.25em');
      image.style.setProperty('object-fit', 'contain');
    });

    if (block) this.styleBlocks(fragment);

    return fragment;
  }

  styleBlocks(fragment: DocumentFragment) {
    const { theme } = this.input;

    fragment.querySelectorAll('p').forEach((paragraph, index, all) => {
      paragraph.style.setProperty(
        'margin',
        index === all.length - 1 ? '0' : '0 0 0.7em',
      );
    });
    fragment.querySelectorAll('blockquote').forEach((quote) => {
      quote.style.setProperty('margin', '0 0 0.7em');
      quote.style.setProperty('padding-left', '10px');
      quote.style.setProperty('border-left', `3px solid ${theme.border}`);
      quote.style.setProperty('color', theme.dim);
    });
    fragment.querySelectorAll<HTMLElement>('ul, ol').forEach((list) => {
      list.style.setProperty('margin', '0 0 0.7em');
      list.style.setProperty('padding-left', '1.4em');
    });
    fragment.querySelectorAll<HTMLElement>('pre, code').forEach((code) => {
      code.style.setProperty('font-family', 'ui-monospace, Menlo, monospace');
      code.style.setProperty('white-space', 'pre-wrap');
    });
  }

  poll(poll: NonNullable<CapturePost['poll']>): HTMLElement {
    const { theme } = this.input;
    const list = this.el('div', {
      display: 'flex',
      'flex-direction': 'column',
      gap: '4px',
      'margin-top': '8px',
    });

    poll.options.forEach((option) => {
      const percent =
        poll.total > 0 ? Math.round((option.votes / poll.total) * 100) : 0;
      const row = this.el('div', {
        display: 'flex',
        gap: '8px',
        padding: '6px 10px',
        'border-radius': '8px',
        background: theme.surface,
      });
      row.appendChild(
        this.el(
          'span',
          { 'font-weight': '800', 'min-width': '3em' },
          `${percent}%`,
        ),
      );
      const title = this.el('span');
      title.appendChild(this.richText(option.titleHtml));
      row.appendChild(title);
      list.appendChild(row);
    });

    return list;
  }

  media(post: CapturePost): HTMLElement {
    const items = post.media;
    const single = items.length === 1;
    const grid = this.el('div', {
      display: 'flex',
      'flex-wrap': 'wrap',
      gap: '4px',
      'margin-top': '8px',
    });

    items.forEach((item) => {
      grid.appendChild(this.mediaItem(item, post.sensitive, single));
    });

    return grid;
  }

  mediaItem(
    item: CaptureMedia,
    sensitive: boolean,
    single: boolean,
  ): HTMLElement {
    const { theme, labels } = this.input;
    const width = single
      ? CAPTURE_CONTENT_WIDTH
      : (CAPTURE_CONTENT_WIDTH - 4) / 2;
    const aspect = Math.min(Math.max(item.aspect ?? 16 / 9, 0.6), 3);
    const height = single ? Math.round(width / aspect) : 160;
    const frame: Styles = {
      display: 'grid',
      width: `${width}px`,
      height: `${height}px`,
      'border-radius': '12px',
      background: theme.surface,
      'flex-shrink': '0',
    };

    const hasPicture = !sensitive && item.previewUrl && item.kind !== 'audio';

    if (!hasPicture) {
      const label = sensitive
        ? labels.sensitiveMedia
        : item.kind === 'audio'
          ? labels.audio
          : labels.attachment;
      return this.el(
        'div',
        {
          ...frame,
          height: single ? '72px' : `${height}px`,
          'place-items': 'center',
          color: theme.dim,
          'font-size': '13px',
        },
        label,
      );
    }

    const wrapper = this.el('div', frame);
    const image = this.el('img', {
      display: 'block',
      'grid-area': '1 / 1',
      width: `${width}px`,
      height: `${height}px`,
      'border-radius': '12px',
      'object-fit': 'cover',
    });
    image.setAttribute('src', item.previewUrl ?? '');
    image.setAttribute('alt', item.description);
    wrapper.appendChild(image);

    if (item.kind === 'video') wrapper.appendChild(this.playBadge());

    return wrapper;
  }

  playBadge(): HTMLElement {
    return this.el(
      'div',
      {
        'grid-area': '1 / 1',
        'place-self': 'center',
        width: '44px',
        height: '44px',
        'border-radius': '50%',
        background: 'rgba(0, 0, 0, 0.55)',
        color: '#ffffff',
        display: 'flex',
        'align-items': 'center',
        'justify-content': 'center',
        'font-size': '18px',
      },
      '▶',
    );
  }
}

export const buildCaptureTree = (input: BuildCaptureInput): HTMLElement =>
  new CaptureBuilder(input).build();
