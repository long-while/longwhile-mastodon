import fontUrl from '@/fonts/pretendard/PretendardVariable.woff2?url';

import { CAPTURE_FONT_FAMILY } from './render';

export const CAPTURE_WEB_FONT_NAME = 'LW Capture Pretendard';
const FONT_WEIGHTS = '45 920';

export interface CaptureWebFont {
  buffer: ArrayBuffer;
  dataUri: string;
  family: string;
}

export const supportsCaptureWebFont = (
  userAgent: string = navigator.userAgent,
): boolean =>
  !(
    userAgent.includes('AppleWebKit') &&
    !/Chrome|Chromium|Edg\//.test(userAgent)
  );

export const captureFontFamily = (webFont: boolean): string =>
  webFont
    ? `"${CAPTURE_WEB_FONT_NAME}", ${CAPTURE_FONT_FAMILY}`
    : CAPTURE_FONT_FAMILY;

export const fontFaceCss = (font: CaptureWebFont): string =>
  `@font-face{font-family:"${CAPTURE_WEB_FONT_NAME}";src:url(${font.dataUri}) format("woff2");font-weight:${FONT_WEIGHTS};font-style:normal;}`;

const toBase64 = (buffer: ArrayBuffer): string => {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary);
};

let pending: Promise<CaptureWebFont | null> | undefined;

export const loadCaptureWebFont = (): Promise<CaptureWebFont | null> => {
  if (!supportsCaptureWebFont()) return Promise.resolve(null);

  pending ??= fetch(fontUrl, { credentials: 'same-origin' })
    .then(async (response) => {
      if (!response.ok) throw new Error(`font HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      return {
        buffer,
        dataUri: `data:font/woff2;base64,${toBase64(buffer)}`,
        family: captureFontFamily(true),
      };
    })
    .catch((error: unknown) => {
      console.warn(
        'capture: Pretendard unavailable, using system fonts',
        error,
      );
      pending = undefined;
      return null;
    });

  return pending;
};

export const installCaptureWebFont = async (
  doc: Document,
  font: CaptureWebFont,
): Promise<boolean> => {
  const FontFaceInFrame = doc.defaultView?.FontFace;
  if (!FontFaceInFrame) return false;

  const alreadyThere = Array.from(doc.fonts).some(
    (face) => face.family.replace(/"/g, '') === CAPTURE_WEB_FONT_NAME,
  );
  if (alreadyThere) return true;

  try {
    const face = new FontFaceInFrame(
      CAPTURE_WEB_FONT_NAME,
      font.buffer.slice(0),
      {
        weight: FONT_WEIGHTS,
      },
    );
    await face.load();
    doc.fonts.add(face);
    return true;
  } catch (error) {
    console.warn('capture: could not install Pretendard in the frame', error);
    return false;
  }
};
