export const MAX_CANVAS_AREA = 16_777_216;
export const MAX_CANVAS_SIDE = 16_384;
export const DEFAULT_SCALE = 2;
const SAFETY = 0.94;

export const maxPageHeight = (width: number, scale = DEFAULT_SCALE): number =>
  Math.floor(
    Math.min(
      (MAX_CANVAS_AREA * SAFETY) / (width * scale * scale),
      (MAX_CANVAS_SIDE * SAFETY) / scale,
    ),
  );

export const pageScale = (
  width: number,
  height: number,
  preferred = DEFAULT_SCALE,
): number => {
  const byArea = Math.sqrt((MAX_CANVAS_AREA * SAFETY) / (width * height));
  const bySide = (MAX_CANVAS_SIDE * SAFETY) / Math.max(width, height);
  return Math.max(0.1, Math.min(preferred, byArea, bySide));
};

export const planPages = (
  heights: readonly number[],
  maxHeight: number,
  chrome = 0,
): number[][] => {
  const pages: number[][] = [];
  let current: number[] = [];
  let used = chrome;

  heights.forEach((height, index) => {
    if (current.length > 0 && used + height > maxHeight) {
      pages.push(current);
      current = [];
      used = chrome;
    }
    current.push(index);
    used += height;
  });

  if (current.length > 0) pages.push(current);

  return pages;
};

const INVALID_XML_CHARS =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export const stripInvalidXmlChars = (markup: string): string =>
  markup.replace(INVALID_XML_CHARS, '');

export const svgMarkup = (
  root: HTMLElement,
  width: number,
  height: number,
  scale: number,
  fontCss?: string,
): string => {
  const xhtml = stripInvalidXmlChars(
    new XMLSerializer().serializeToString(root),
  );
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width * scale)}" height="${Math.round(height * scale)}" viewBox="0 0 ${width} ${height}">`,
    fontCss ? `<defs><style>${fontCss}</style></defs>` : '',
    `<foreignObject x="0" y="0" width="${width}" height="${height}">`,
    xhtml,
    '</foreignObject>',
    '</svg>',
  ].join('');
};

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'sync';
    image.onload = () => {
      resolve(image);
    };
    image.onerror = () => {
      reject(new Error('capture SVG failed to load'));
    };
    image.src = src;
  });

const isWebKit = () =>
  navigator.userAgent.includes('AppleWebKit') &&
  !/Chrome|Chromium|Edg\//.test(navigator.userAgent);

const nextFrame = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 60);
  });

const canvasToBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('canvas.toBlob returned null (canvas too large?)'));
      }
    }, 'image/png');
  });

export interface RasterizeSize {
  width: number;
  height: number;
  scale: number;
  background: string;
  fontCss?: string;
}

export const rasterizeTree = async (
  root: HTMLElement,
  { width, height, scale, background, fontCss }: RasterizeSize,
): Promise<Blob> => {
  const svg = svgMarkup(root, width, height, scale, fontCss);
  const image = await loadImage(
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  );

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);

  const context = canvas.getContext('2d');
  if (!context) throw new Error('2d canvas context is unavailable');

  const passes = isWebKit() ? 3 : 1;
  for (let pass = 0; pass < passes; pass += 1) {
    if (pass > 0) await nextFrame();
    context.fillStyle = background;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
  }

  try {
    return await canvasToBlob(canvas);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
};
