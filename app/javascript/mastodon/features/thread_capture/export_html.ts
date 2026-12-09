const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

interface StandaloneHtmlInput {
  root: HTMLElement;
  title: string;
  background: string;
  remoteImages: boolean;
}

export const standaloneHtml = ({
  root,
  title,
  background,
  remoteImages,
}: StandaloneHtmlInput): string => {
  const imageSources = remoteImages ? 'data: https:' : 'data:';
  const csp = `default-src 'none'; img-src ${imageSources}; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'`;
  const bodyStyle = `margin: 0; padding: 24px 0; display: flex; justify-content: center; background: ${background};`;

  return [
    '<!DOCTYPE html>',
    '<html lang="ko">',
    '<head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${escapeHtml(csp)}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    `<title>${escapeHtml(title)}</title>`,
    '</head>',
    `<body style="${escapeHtml(bodyStyle)}">`,
    root.outerHTML,
    '</body>',
    '</html>',
    '',
  ].join('\n');
};
