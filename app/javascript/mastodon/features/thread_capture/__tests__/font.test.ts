import {
  CAPTURE_WEB_FONT_NAME,
  captureFontFamily,
  fontFaceCss,
  supportsCaptureWebFont,
} from '../font';
import { svgMarkup } from '../rasterize';
import { CAPTURE_FONT_FAMILY } from '../render';

const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const EDGE = `${CHROME} Edg/131.0`;
const FIREFOX =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0';
const SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

describe('capture web font', () => {
  it('is used on Chromium and Firefox, not on WebKit', () => {
    expect(supportsCaptureWebFont(CHROME)).toBe(true);
    expect(supportsCaptureWebFont(EDGE)).toBe(true);
    expect(supportsCaptureWebFont(FIREFOX)).toBe(true);
    expect(supportsCaptureWebFont(SAFARI)).toBe(false);
    expect(supportsCaptureWebFont(IOS)).toBe(false);
  });

  it('puts Pretendard first and keeps the system fonts as fallback', () => {
    expect(captureFontFamily(true)).toBe(
      `"${CAPTURE_WEB_FONT_NAME}", ${CAPTURE_FONT_FAMILY}`,
    );
    expect(captureFontFamily(false)).toBe(CAPTURE_FONT_FAMILY);
  });

  it('embeds the font file inside the SVG that becomes the PNG', () => {
    const css = fontFaceCss({
      buffer: new ArrayBuffer(0),
      dataUri: 'data:font/woff2;base64,AAAA',
      family: captureFontFamily(true),
    });
    const root = document.createElement('div');
    root.textContent = '안녕';

    const svg = svgMarkup(root, 600, 100, 2, css);

    expect(css).toContain(`font-family:"${CAPTURE_WEB_FONT_NAME}"`);
    expect(css).toContain('font-weight:45 920');
    expect(svg).toContain(
      '<defs><style>@font-face{font-family:"LW Capture Pretendard";src:url(data:font/woff2;base64,AAAA)',
    );
    expect(svg.indexOf('<defs>')).toBeLessThan(svg.indexOf('<foreignObject'));
  });

  it('adds nothing to the SVG without a font', () => {
    const root = document.createElement('div');

    expect(svgMarkup(root, 600, 100, 2)).not.toContain('<style>');
  });
});
