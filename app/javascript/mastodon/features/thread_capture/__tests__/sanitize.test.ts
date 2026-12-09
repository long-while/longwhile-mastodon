import { sanitizeContentHtml, sanitizeStyle } from '../sanitize';

const mention = (name: string) =>
  `<span class="h-card"><a href="https://longwhile.test/@${name}" class="u-url mention">@<span>${name}</span></a></span>`;

describe('sanitizeContentHtml with stripLeadingMentions', () => {
  const strip = (html: string) =>
    sanitizeContentHtml(html, { stripLeadingMentions: true });

  it('removes every mention at the head of the first paragraph', () => {
    expect(strip(`<p>${mention('a')} ${mention('b')} hello</p>`)).toBe(
      '<p>hello</p>',
    );
  });

  it('keeps mentions in the middle of a sentence', () => {
    const html = strip(`<p>${mention('a')} hi ${mention('b')}!</p>`);

    expect(html).toMatch(/^<p>hi <span class="h-card">/);
    expect(html).toContain('@<span>b</span></a></span>!</p>');
    expect(html).not.toContain('@<span>a</span>');
  });

  it('keeps hashtags at the head', () => {
    expect(
      strip(
        '<p><a href="https://longwhile.test/tags/x" class="mention hashtag">#<span>x</span></a> hi</p>',
      ),
    ).toContain('#<span>x</span>');
  });

  it('keeps the mentions when nothing else would be left', () => {
    expect(strip(`<p>${mention('a')}</p>`)).toContain('@<span>a</span>');
  });

  it('drops a first paragraph that held only mentions', () => {
    expect(strip(`<p>${mention('a')}</p><p>body</p>`)).toBe('<p>body</p>');
  });
});

describe('sanitizeContentHtml', () => {
  it('drops scripts, styles and embedded frames with their contents', () => {
    const html = sanitizeContentHtml(
      '<p>hi<script>alert(1)</script><style>p{}</style><iframe src="https://x"></iframe><svg><a href="#">x</a></svg></p>',
    );

    expect(html).toBe('<p>hi</p>');
  });

  it('drops event handler attributes', () => {
    const html = sanitizeContentHtml(
      '<p onclick="alert(1)" onmouseover="x()">a<img src="https://longwhile.test/e.png" onerror="alert(1)" alt="e"></p>',
    );

    expect(html).not.toMatch(/on(click|mouseover|error)/);
    expect(html).toContain('src="https://longwhile.test/e.png"');
  });

  it('removes javascript: links but keeps their text', () => {
    const html = sanitizeContentHtml(
      '<p><a href="javascript:alert(1)">click</a> <a href="https://ok.test/">ok</a></p>',
    );

    expect(html).not.toContain('javascript:');
    expect(html).toContain('>click</a>');
    expect(html).toContain('href="https://ok.test/"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
  });

  it('unwraps unknown tags instead of dropping their text', () => {
    expect(sanitizeContentHtml('<p><marquee>moving</marquee></p>')).toBe(
      '<p>moving</p>',
    );
  });

  it('keeps the text-decoration styles of the formatter and drops the rest', () => {
    const html = sanitizeContentHtml(
      '<p><span style="color: #ff0000; position: fixed; background-image: url(https://evil.test/x.png)">red</span></p>',
    );

    expect(html).toBe('<p><span style="color: #ff0000">red</span></p>');
  });

  it('removes the hidden parts of shortened links and marks the cut with an ellipsis', () => {
    const html = sanitizeContentHtml(
      '<p><a href="https://example.test/very/long"><span class="invisible">https://</span><span class="ellipsis">example.test/ve</span><span class="invisible">ry/long</span></a></p>',
    );

    expect(html).toContain('>example.test/ve…</span></a>');
    expect(html).not.toContain('https://</span>');
  });

  it('replaces mentions with their alias when anonymizing', () => {
    const html = sanitizeContentHtml(
      '<p><span class="h-card"><a href="https://longwhile.test/@alice" class="u-url mention">@<span>alice</span></a></span> hi</p>',
      {
        mentionLabel: (href) =>
          href === 'https://longwhile.test/@alice' ? 'B' : null,
      },
    );

    expect(html).toContain('@B');
    expect(html).not.toContain('alice');
  });

  it('keeps hashtags as links when anonymizing', () => {
    const html = sanitizeContentHtml(
      '<p><a href="https://longwhile.test/tags/cats" class="mention hashtag" rel="tag">#<span>cats</span></a></p>',
      { mentionLabel: () => 'A' },
    );

    expect(html).toContain('#<span>cats</span>');
  });

  it('only allows image data URIs and web images', () => {
    expect(sanitizeContentHtml('<img src="javascript:alert(1)" alt="x">')).toBe(
      'x',
    );
    expect(
      sanitizeContentHtml('<img src="data:text/html,<b>x</b>" alt="y">'),
    ).toBe('y');
    expect(
      sanitizeContentHtml('<img src="data:image/png;base64,AAAA" alt="z">'),
    ).toContain('src="data:image/png;base64,AAAA"');
  });

  it('unwraps <picture> to its image', () => {
    const html = sanitizeContentHtml(
      '<picture><source srcset="https://x.test/dark.svg"><img class="emojione" src="https://x.test/light.svg" alt="😀"></picture>',
    );

    expect(html).toBe(
      '<img class="emojione" src="https://x.test/light.svg" alt="😀">',
    );
  });
});

describe('sanitizeStyle', () => {
  it('rejects expressions and escapes', () => {
    expect(sanitizeStyle('color: expression(alert(1))')).toBe('');
    expect(sanitizeStyle('color: \\72 ed')).toBe('');
  });

  it('keeps the theme link variable used by the formatter', () => {
    expect(
      sanitizeStyle(
        'color: var(--color-brand-longwhile-links); text-decoration: underline;',
      ),
    ).toBe(
      'color: var(--color-brand-longwhile-links); text-decoration: underline',
    );
  });

  it('only allows block-ish display values', () => {
    expect(sanitizeStyle('display: block; text-align: center')).toBe(
      'display: block; text-align: center',
    );
    expect(sanitizeStyle('display: none')).toBe('');
  });
});
