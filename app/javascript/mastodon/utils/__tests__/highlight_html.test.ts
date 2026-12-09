import { HIGHLIGHT_CLASS_NAME, highlightHtml } from '../highlight_html';

const mark = (text: string) =>
  `<mark class="${HIGHLIGHT_CLASS_NAME}">${text}</mark>`;

describe('highlightHtml', () => {
  it('marks a Korean match in plain text', () => {
    expect(highlightHtml('<p>오늘 날씨가 좋다</p>', '날씨')).toBe(
      `<p>오늘 ${mark('날씨')}가 좋다</p>`,
    );
  });

  it('marks every occurrence, case-insensitively', () => {
    expect(highlightHtml('<p>Cat cat CAT dog</p>', 'cat')).toBe(
      `<p>${mark('Cat')} ${mark('cat')} ${mark('CAT')} dog</p>`,
    );
  });

  it('never touches attributes, even when they contain the query', () => {
    const html =
      '<p><a href="https://example.com/날씨" class="날씨" title="날씨">링크</a> 날씨</p>';

    expect(highlightHtml(html, '날씨')).toBe(
      `<p><a href="https://example.com/날씨" class="날씨" title="날씨">링크</a> ${mark('날씨')}</p>`,
    );
  });

  it('does not match tag or attribute names', () => {
    const html = '<p><span style="color: #f00;">빨강</span></p>';

    expect(highlightHtml(html, 'span')).toBe(html);
    expect(highlightHtml(html, 'color')).toBe(html);
  });

  it('marks text inside links and mentions', () => {
    const html =
      '<p><span class="h-card"><a href="https://ex.test/@alice" class="u-url mention">@<span>alice</span></a></span> 안녕</p>';

    expect(highlightHtml(html, 'ali')).toBe(
      `<p><span class="h-card"><a href="https://ex.test/@alice" class="u-url mention">@<span>${mark('ali')}ce</span></a></span> 안녕</p>`,
    );
  });

  it('marks a match that formatting split across elements', () => {
    expect(
      highlightHtml('<p>안<strong>녕하</strong>세요</p>', '안녕하세'),
    ).toBe(
      `<p>${mark('안')}<strong>${mark('녕하')}</strong>${mark('세')}요</p>`,
    );
  });

  it('keeps special characters in text escaped', () => {
    expect(highlightHtml('<p>a &lt;b&gt; &amp; c</p>', '<b>')).toBe(
      `<p>a ${mark('&lt;b&gt;')} &amp; c</p>`,
    );
  });

  it('returns the HTML unchanged without a query or a match', () => {
    const html = '<p>본문</p>';

    expect(highlightHtml(html, '')).toBe(html);
    expect(highlightHtml(html, '   ')).toBe(html);
    expect(highlightHtml(html, null)).toBe(html);
    expect(highlightHtml(html, '없음')).toBe(html);
  });

  it('keeps positions right around characters whose lowercase is longer', () => {
    expect(highlightHtml('<p>İstanbul 날씨</p>', '날씨')).toBe(
      `<p>İstanbul ${mark('날씨')}</p>`,
    );
  });
});

describe('highlightHtml with hostile queries', () => {
  const parse = (html: string) => {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content;
  };

  it('treats a script tag in the query as text', () => {
    const result = highlightHtml(
      '<p>&lt;script&gt;alert(1)&lt;/script&gt; 글</p>',
      '<script>',
    );

    expect(result).toBe(
      `<p>${mark('&lt;script&gt;')}alert(1)&lt;/script&gt; 글</p>`,
    );
    expect(parse(result).querySelector('script')).toBeNull();
  });

  it('does not create elements when the query looks like markup but does not match', () => {
    const result = highlightHtml('<p>안녕</p>', '<img src=x onerror=alert(1)>');

    expect(result).toBe('<p>안녕</p>');
  });

  it('keeps quotes and ampersands escaped and attributes intact', () => {
    const html =
      '<p><a href="https://ex.test/?a=1&amp;b=&quot;2&quot;" title="&quot; &amp;">say "hi" &amp; bye</a></p>';
    const result = highlightHtml(html, '" &');
    const link = parse(result).querySelector('a');

    expect(link?.getAttribute('href')).toBe('https://ex.test/?a=1&b="2"');
    expect(link?.getAttribute('title')).toBe('" &');
    expect(link?.querySelector('mark')?.textContent).toBe('" &');
    expect(link?.attributes).toHaveLength(2);
  });

  it('never moves link text into the href', () => {
    const html =
      '<p><a href="https://ex.test/safe" rel="nofollow">javascript:alert(1)</a></p>';
    const link = parse(highlightHtml(html, 'javascript')).querySelector('a');

    expect(link?.getAttribute('href')).toBe('https://ex.test/safe');
    expect(link?.textContent).toBe('javascript:alert(1)');
    expect(link?.querySelectorAll('mark')).toHaveLength(1);
  });

  it('does not double-mark overlapping matches', () => {
    expect(highlightHtml('<p>aaaa</p>', 'aa')).toBe(
      `<p>${mark('aa')}${mark('aa')}</p>`,
    );
    expect(highlightHtml('<p>aaa</p>', 'aa')).toBe(`<p>${mark('aa')}a</p>`);
  });

  it('marks a match across tags without changing the tags', () => {
    const html = '<p>ab<a href="https://ex.test/" class="mention">cd</a>ef</p>';
    const result = highlightHtml(html, 'bcde');

    expect(result).toBe(
      `<p>a${mark('b')}<a href="https://ex.test/" class="mention">${mark('cd')}</a>${mark('e')}f</p>`,
    );
  });

  it('leaves custom emoji images and their alt text alone', () => {
    const html =
      '<p><img draggable="false" class="emojione custom-emoji" alt=":blobcat:" title=":blobcat:" src="/emoji/blobcat.png"> blobcat</p>';
    const result = highlightHtml(html, 'blobcat');
    const img = parse(result).querySelector('img');

    expect(img?.getAttribute('alt')).toBe(':blobcat:');
    expect(img?.getAttribute('title')).toBe(':blobcat:');
    expect(img?.getAttribute('src')).toBe('/emoji/blobcat.png');
    expect(parse(result).querySelectorAll('mark')).toHaveLength(1);
  });
});
