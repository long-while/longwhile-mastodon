import { buildAliasTable } from './anonymize';
import { standaloneHtml } from './export_html';
import { captureFileName } from './filename';
import type { CaptureWebFont } from './font';
import { fontFaceCss, installCaptureWebFont, loadCaptureWebFont } from './font';
import {
  createMeasureFrame,
  mountInFrame,
  prepareFrameDocument,
} from './frame';
import type { ImageCache } from './images';
import { inlineImages } from './images';
import type { CapturePost } from './model';
import {
  maxPageHeight,
  pageScale,
  planPages,
  rasterizeTree,
} from './rasterize';
import type { CaptureLabels, CaptureOptions, CaptureTheme } from './render';
import { buildCaptureTree, CAPTURE_WIDTH } from './render';

export interface CaptureJob {
  statusId: string;
  posts: readonly CapturePost[];
  options: CaptureOptions;
  theme: CaptureTheme;
  labels: CaptureLabels;
  footer: string;
  title: string;
}

const treeFor = (
  job: CaptureJob,
  posts: readonly CapturePost[],
  aliases: ReturnType<typeof buildAliasTable>,
  footer: string,
  doc: Document,
  fontFamily?: string,
) =>
  buildCaptureTree({
    posts,
    options: job.options,
    theme: job.theme,
    labels: job.labels,
    aliases,
    footer,
    doc,
    fontFamily,
  });

const prepareFont = async (doc: Document): Promise<CaptureWebFont | null> => {
  const font = await loadCaptureWebFont();
  if (!font) return null;
  return (await installCaptureWebFont(doc, font)) ? font : null;
};

const measurePosts = (root: HTMLElement) => {
  const heights = Array.from(
    root.querySelectorAll<HTMLElement>('[data-capture-post]'),
  ).map((post) => post.offsetHeight);
  const total = root.offsetHeight;
  const chrome = total - heights.reduce((sum, height) => sum + height, 0);

  return { heights, chrome };
};

export const createPngFiles = async (job: CaptureJob): Promise<File[]> => {
  const frame = createMeasureFrame();

  try {
    const doc = prepareFrameDocument(frame);
    const font = await prepareFont(doc);
    const fontFamily = font?.family;
    const fontCss = font ? fontFaceCss(font) : undefined;
    const aliases = buildAliasTable(job.posts);
    const whole = mountInFrame(
      frame,
      treeFor(job, job.posts, aliases, job.footer, doc, fontFamily),
    );
    const { heights, chrome } = measurePosts(whole);
    const pages = planPages(heights, maxPageHeight(CAPTURE_WIDTH), chrome);
    const cache: ImageCache = new Map();
    const files: File[] = [];

    for (const [index, page] of pages.entries()) {
      const footer =
        pages.length > 1
          ? `${job.footer} · ${index + 1}/${pages.length}`
          : job.footer;
      const posts = page
        .map((postIndex) => job.posts[postIndex])
        .filter((post): post is CapturePost => !!post);
      const tree = treeFor(job, posts, aliases, footer, doc, fontFamily);

      await inlineImages(tree, cache);
      const height = mountInFrame(frame, tree).offsetHeight;
      const blob = await rasterizeTree(tree, {
        width: CAPTURE_WIDTH,
        height,
        scale: pageScale(CAPTURE_WIDTH, height),
        background: job.theme.background,
        fontCss,
      });

      files.push(
        new File(
          [blob],
          captureFileName(job.statusId, 'png', {
            index,
            total: pages.length,
          }),
          { type: 'image/png' },
        ),
      );
    }

    return files;
  } finally {
    frame.remove();
  }
};

export const createHtmlFile = async (
  job: CaptureJob,
  { embedImages }: { embedImages: boolean },
): Promise<File> => {
  const aliases = buildAliasTable(job.posts);
  const tree = treeFor(job, job.posts, aliases, job.footer, document);

  if (embedImages) await inlineImages(tree);

  const html = standaloneHtml({
    root: tree,
    title: job.title,
    background: job.theme.background,
    remoteImages: !embedImages,
  });

  return new File([html], captureFileName(job.statusId, 'html'), {
    type: 'text/html',
  });
};
