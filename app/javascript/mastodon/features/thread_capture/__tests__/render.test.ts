import { labels, makePost, theme } from '../__fixtures__/capture';
import { buildAliasTable } from '../anonymize';
import { standaloneHtml } from '../export_html';
import { inlineImages, PLACEHOLDER_IMAGE } from '../images';
import type { CapturePost } from '../model';
import type { CaptureOptions } from '../render';
import { buildCaptureTree } from '../render';

const allOn: CaptureOptions = {
  includeMedia: true,
  anonymize: false,
  showTime: true,
};

const build = (posts: CapturePost[], options: Partial<CaptureOptions> = {}) =>
  buildCaptureTree({
    posts,
    options: { ...allOn, ...options },
    theme,
    labels,
    aliases: buildAliasTable(posts),
    footer: 'longwhile.test',
  });

const root = makePost('1');
const reply = makePost('2', {
  inReplyToId: '1',
  contentHtml:
    '<p><span class="h-card"><a href="https://longwhile.test/@user1" class="u-url mention">@<span>user1</span></a></span> answer</p>',
  mentions: [
    { id: 'acc-1', url: 'https://longwhile.test/@user1', acct: 'user1' },
  ],
});

describe('buildCaptureTree', () => {
  it('styles everything with attributes only, never a <style> element', () => {
    const tree = build([root, reply]);

    expect(tree.querySelector('style, link, script')).toBeNull();
    expect(tree.getAttribute('style')).toContain('width: 600px');
  });

  it('marks every post so pages can be split between posts', () => {
    const tree = build([root, reply]);

    expect(
      Array.from(tree.querySelectorAll<HTMLElement>('[data-capture-post]')).map(
        (post) => post.dataset.capturePost,
      ),
    ).toEqual(['1', '2']);
  });

  it('shows names, handles, avatars and time by default', () => {
    const text = build([root]).textContent;

    expect(text).toContain('User 1');
    expect(text).toContain('@user1');
    expect(text).toContain('2026');
    expect(build([root]).querySelector('img')?.getAttribute('src')).toBe(
      root.account.avatarUrl,
    );
  });

  it('hides names, handles, avatars and mentioned handles when anonymizing', () => {
    const tree = build([root, reply], { anonymize: true });
    const text = tree.textContent;

    expect(text).not.toContain('User 1');
    expect(text).not.toContain('user1');
    expect(text).toContain('answer');
    expect(tree.querySelectorAll('img')).toHaveLength(0);
    expect(tree.innerHTML).not.toContain('avatars/');
  });

  it('drops the reply mentions at the head of a reply, like the timeline does', () => {
    const content = build([root, reply]).querySelectorAll(
      '[data-capture-post="2"] p',
    );

    expect(content[0]?.textContent).toBe('answer');
  });

  it('keeps leading mentions of a post that is not a reply', () => {
    const post = makePost('3', { contentHtml: reply.contentHtml });

    expect(build([post]).textContent).toContain('@user1 answer');
  });

  it('leaves the time out when asked', () => {
    expect(build([root], { showTime: false }).textContent).not.toContain(
      '2026',
    );
  });

  it('draws the thread line only between a post and its direct reply', () => {
    const other = makePost('3');
    const tree = build([root, reply, other]);
    const posts = Array.from(
      tree.querySelectorAll<HTMLElement>('[data-capture-post]'),
    );

    expect(
      posts.map((post) => (post.firstElementChild?.childElementCount ?? 0) > 1),
    ).toEqual([true, false, false]);
    expect(posts.map((post) => post.style.borderTop !== '')).toEqual([
      false,
      false,
      true,
    ]);
  });

  it('leaves the same gap above and below the thread line', () => {
    const tree = build([root, reply]);
    const line = tree.querySelector<HTMLElement>('[data-capture-post]')
      ?.firstElementChild?.lastElementChild as HTMLElement;
    const next = tree.querySelectorAll<HTMLElement>('[data-capture-post]')[1];

    const top = parseFloat(line.style.marginTop);
    const below =
      parseFloat(next?.style.paddingTop ?? '0') +
      parseFloat(line.style.marginBottom);

    expect(top).toBe(4);
    expect(below).toBe(top);
  });

  it('writes the header as "name @handle · time"', () => {
    const header = build([root]).querySelector('[data-capture-post]')
      ?.lastElementChild?.firstElementChild as HTMLElement;
    const parts = Array.from(header.children).map((part) => part.textContent);

    expect(parts[1]).toBe('@user1');
    expect(parts[2]).toMatch(/^· 2026/);
  });

  it('wraps Korean like the timeline does, by syllable with strict line-break rules', () => {
    const tree = build([root]);

    expect(tree.style.wordBreak).toBe('normal');
    expect(tree.style.getPropertyValue('line-break')).toBe('strict');
  });

  it('puts the footer at the bottom right', () => {
    const footer = build([root]).lastElementChild as HTMLElement;

    expect(footer.textContent).toBe('longwhile.test');
    expect(footer.style.textAlign).toBe('right');
  });

  it('replaces media with a note when media is left out', () => {
    const post = makePost('4', {
      media: [
        {
          kind: 'image',
          previewUrl: 'https://x.test/a.png',
          aspect: 1,
          description: '',
        },
        {
          kind: 'image',
          previewUrl: 'https://x.test/b.png',
          aspect: 1,
          description: '',
        },
      ],
    });

    const without = build([post], { includeMedia: false });
    expect(without.textContent).toContain('미디어 2개 생략');
    expect(without.innerHTML).not.toContain('x.test/a.png');

    const withMedia = build([post]);
    expect(withMedia.innerHTML).toContain('x.test/a.png');
  });

  it('does not show sensitive pictures, only a label', () => {
    const post = makePost('5', {
      sensitive: true,
      media: [
        {
          kind: 'image',
          previewUrl: 'https://x.test/nsfw.png',
          aspect: 1,
          description: '',
        },
      ],
    });
    const tree = build([post]);

    expect(tree.innerHTML).not.toContain('nsfw.png');
    expect(tree.textContent).toContain('민감한 미디어');
  });

  it('keeps a collapsed content warning collapsed', () => {
    const post = makePost('6', {
      spoilerHtml: 'spoilers',
      contentHidden: true,
      contentHtml: '<p>secret</p>',
    });
    const text = build([post]).textContent;

    expect(text).toContain('spoilers');
    expect(text).toContain('(내용 가림)');
    expect(text).not.toContain('secret');
  });
});

describe('standaloneHtml', () => {
  it('is one document with a locking CSP and no scripts', () => {
    const html = standaloneHtml({
      root: build([root, reply]),
      title: '대화 캡처 <b>',
      background: '#ffffff',
      remoteImages: false,
    });

    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain("default-src 'none'; img-src data:;");
    expect(html).not.toMatch(/<script|<link/i);
    expect(html).toContain('<title>대화 캡처 &lt;b&gt;</title>');
  });

  it('allows web images only when they were left as links', () => {
    const html = standaloneHtml({
      root: build([root]),
      title: 't',
      background: '#fff',
      remoteImages: true,
    });

    expect(html).toContain('img-src data: https:;');
  });
});

describe('inlineImages', () => {
  const pngResponse = () =>
    new Response(new Uint8Array([137, 80, 78, 71]), {
      status: 200,
      headers: { 'Content-Type': 'image/png' },
    });

  it('turns fetched images into data URIs and asks once per URL', async () => {
    const fetcher = vi.fn(() => Promise.resolve(pngResponse()));
    const tree = build([root, makePost('7', { account: root.account })]);

    await inlineImages(tree, new Map(), fetcher as unknown as typeof fetch);

    expect(fetcher).toHaveBeenCalledTimes(1);
    tree.querySelectorAll('img').forEach((image) => {
      expect(image.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    });
  });

  it('falls back to a placeholder when an image cannot be read', async () => {
    const fetcher = vi.fn(() => Promise.reject(new TypeError('CORS')));
    const tree = build([root]);

    await inlineImages(tree, new Map(), fetcher as unknown as typeof fetch);

    expect(tree.querySelector('img')?.getAttribute('src')).toBe(
      PLACEHOLDER_IMAGE,
    );
  });

  it('refuses responses that are not images', async () => {
    const fetcher = vi.fn(() =>
      Promise.resolve(
        new Response('<html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
      ),
    );
    const tree = build([root]);

    await inlineImages(tree, new Map(), fetcher as unknown as typeof fetch);

    expect(tree.querySelector('img')?.getAttribute('src')).toBe(
      PLACEHOLDER_IMAGE,
    );
  });

  it('falls back to the text of an emoji that cannot be read', async () => {
    const fetcher = vi.fn(() =>
      Promise.resolve(new Response(null, { status: 404 })),
    );
    const post = makePost('8', {
      contentHtml:
        '<p>hi <img class="emojione" src="https://x.test/emoji/1f600.svg" alt="😀"></p>',
    });
    const tree = build([post], { anonymize: true });

    await inlineImages(tree, new Map(), fetcher as unknown as typeof fetch);

    expect(tree.textContent).toContain('hi 😀');
  });
});

describe('WebKit foreignObject layers', () => {
  it('never uses positioning or clipping in the capture tree', () => {
    const post = makePost('9', {
      media: [
        {
          kind: 'video',
          previewUrl: 'https://x.test/v.png',
          aspect: 1,
          description: '',
        },
        {
          kind: 'image',
          previewUrl: 'https://x.test/i.png',
          aspect: 1,
          description: '',
        },
      ],
      poll: { options: [{ titleHtml: 'yes', votes: 1 }], total: 1 },
      spoilerHtml: 'cw',
    });
    const tree = build([root, post]);
    const offenders = [tree, ...tree.querySelectorAll<HTMLElement>('*')].filter(
      (element) =>
        element.style.position !== '' ||
        element.style.overflow !== '' ||
        element.style.transform !== '' ||
        element.style.opacity !== '',
    );

    expect(offenders).toEqual([]);
  });
});
