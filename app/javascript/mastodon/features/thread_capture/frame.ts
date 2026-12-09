import { CAPTURE_WIDTH } from './render';

export const prepareFrameDocument = (frame: HTMLIFrameElement): Document => {
  const doc = frame.contentDocument;
  if (!doc) throw new Error('capture frame has no document');

  if (doc.compatMode !== 'CSS1Compat') {
    doc.open();
    doc.write(
      '<!DOCTYPE html><html lang="ko"><head></head><body></body></html>',
    );
    doc.close();
  }

  doc.body.style.setProperty('margin', '0');
  return doc;
};

export const mountInFrame = (
  frame: HTMLIFrameElement,
  tree: HTMLElement,
): HTMLElement => {
  const doc = prepareFrameDocument(frame);
  const node = tree.ownerDocument === doc ? tree : doc.adoptNode(tree);

  doc.body.replaceChildren(node);
  return node;
};

export const createMeasureFrame = (): HTMLIFrameElement => {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  Object.assign(frame.style, {
    position: 'fixed',
    left: '-100000px',
    top: '0',
    width: `${CAPTURE_WIDTH}px`,
    height: '100px',
    border: '0',
    visibility: 'hidden',
    pointerEvents: 'none',
  });
  document.body.appendChild(frame);
  prepareFrameDocument(frame);
  return frame;
};
