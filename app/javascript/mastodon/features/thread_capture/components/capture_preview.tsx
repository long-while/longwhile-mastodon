import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { buildAliasTable } from '../anonymize';
import { installCaptureWebFont, loadCaptureWebFont } from '../font';
import { mountInFrame } from '../frame';
import type { CapturePost } from '../model';
import type { CaptureLabels, CaptureOptions, CaptureTheme } from '../render';
import { buildCaptureTree, CAPTURE_WIDTH } from '../render';

interface CapturePreviewProps {
  posts: readonly CapturePost[];
  options: CaptureOptions;
  theme: CaptureTheme;
  labels: CaptureLabels;
  footer: string;
  title: string;
}

const useWidth = (ref: React.RefObject<HTMLElement | null>) => {
  const [width, setWidth] = useState(CAPTURE_WIDTH);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    const update = () => {
      if (element.clientWidth > 0) setWidth(element.clientWidth);
    };
    update();

    if (typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [ref]);

  return width;
};

export const CapturePreview: React.FC<CapturePreviewProps> = ({
  posts,
  options,
  theme,
  labels,
  footer,
  title,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(0);
  const [fontFamily, setFontFamily] = useState<string | undefined>();
  const width = useWidth(wrapperRef);

  useEffect(() => {
    let cancelled = false;
    const isCancelled = () => cancelled;

    void loadCaptureWebFont().then(async (font) => {
      const doc = frameRef.current?.contentDocument;
      if (!font || !doc || isCancelled()) return;
      const installed = await installCaptureWebFont(doc, font);
      if (installed && !isCancelled()) setFontFamily(font.family);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const scale = Math.min(1, width / CAPTURE_WIDTH);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const doc = frame.contentDocument;
    if (!doc) return;

    const tree = buildCaptureTree({
      posts,
      options,
      theme,
      labels,
      aliases: buildAliasTable(posts),
      footer,
      doc,
      fontFamily,
    });
    const mounted = mountInFrame(frame, tree);
    const measure = () => {
      setHeight(mounted.offsetHeight);
    };
    measure();

    mounted.querySelectorAll('img').forEach((image) => {
      image.addEventListener('load', measure, { once: true });
    });
  }, [posts, options, theme, labels, footer, fontFamily]);

  return (
    <div
      ref={wrapperRef}
      className='thread-capture-modal__preview'
      style={{ height: height * scale }}
    >
      <iframe
        ref={frameRef}
        title={title}
        sandbox='allow-same-origin'
        tabIndex={-1}
        className='thread-capture-modal__frame'
        style={{
          width: CAPTURE_WIDTH,
          height,
          transform: `scale(${scale})`,
        }}
      />
    </div>
  );
};
