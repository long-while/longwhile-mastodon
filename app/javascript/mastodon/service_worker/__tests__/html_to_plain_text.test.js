import { describe, expect, it } from 'vitest';

import { htmlToPlainText } from '../html_to_plain_text';

describe('htmlToPlainText', () => {
  it('turns paragraphs into blank lines and <br> into line breaks', () => {
    expect(htmlToPlainText('<p>하나<br>둘</p><p>셋</p>')).toBe('하나\n둘\n\n셋');
  });

  it('puts an aligned block on its own line', () => {
    const html = '<p>앞<span style="display: block; text-align: center;">가운데</span>뒤</p>';

    expect(htmlToPlainText(html)).toBe('앞\n가운데\n뒤');
  });

  it('keeps inline spans inline even when nested in a block span', () => {
    const html = '<p>a<span style="display: block; text-align: right;">b <span class="x">c</span> d</span>e</p>';

    expect(htmlToPlainText(html)).toBe('a\nb c d\ne');
  });

  it('does not stack blank lines when blocks touch', () => {
    const html = '<p><span style="display:block">위</span></p><p><span style="display:block">아래</span></p>';

    expect(htmlToPlainText(html)).toBe('위\n\n아래');
  });

  it('unescapes entities and returns an empty string for nothing', () => {
    expect(htmlToPlainText('<p>a &amp; b&nbsp;&lt;c&gt;</p>')).toBe('a & b <c>');
    expect(htmlToPlainText(undefined)).toBe('');
  });
});
