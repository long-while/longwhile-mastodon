const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const CONCURRENCY = 6;

export const PLACEHOLDER_IMAGE = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='4' height='4'><rect width='4' height='4' fill='#8b98a5' fill-opacity='0.35'/></svg>",
)}`;

const CHUNK = 0x8000;

const blobToDataUrl = async (blob: Blob): Promise<string> => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';

  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK));
  }

  const type = blob.type.split(';')[0]?.trim() ?? 'application/octet-stream';
  return `data:${type};base64,${btoa(binary)}`;
};

export const fetchImageAsDataUrl = async (
  url: string,
  fetcher: typeof fetch = fetch,
): Promise<string | null> => {
  try {
    const response = await fetcher(url, {
      mode: 'cors',
      credentials: 'same-origin',
    });
    if (!response.ok) return null;

    const blob = await response.blob();
    if (!blob.type.startsWith('image/') || blob.size > MAX_IMAGE_BYTES) {
      return null;
    }

    return await blobToDataUrl(blob);
  } catch {
    return null;
  }
};

const runPool = async <T>(
  items: readonly T[],
  worker: (item: T) => Promise<void>,
) => {
  let cursor = 0;
  const next = async (): Promise<void> => {
    while (cursor < items.length) {
      const item = items[cursor] as T;
      cursor += 1;
      await worker(item);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, next),
  );
};

export type ImageCache = Map<string, string | null>;

export const inlineImages = async (
  root: HTMLElement,
  cache: ImageCache = new Map(),
  fetcher: typeof fetch = fetch,
): Promise<void> => {
  const images = Array.from(root.querySelectorAll('img'));
  const pending = Array.from(
    new Set(
      images
        .map((image) => image.getAttribute('src') ?? '')
        .filter((src) => src && !src.startsWith('data:') && !cache.has(src)),
    ),
  );

  await runPool(pending, async (src) => {
    cache.set(src, await fetchImageAsDataUrl(src, fetcher));
  });

  images.forEach((image) => {
    const src = image.getAttribute('src') ?? '';
    if (src.startsWith('data:')) return;

    const dataUrl = cache.get(src) ?? null;
    if (dataUrl) {
      image.setAttribute('src', dataUrl);
      return;
    }

    const alt = image.getAttribute('alt') ?? '';
    if (image.classList.contains('emojione') && alt) {
      image.replaceWith(image.ownerDocument.createTextNode(alt));
      return;
    }

    image.setAttribute('src', PLACEHOLDER_IMAGE);
  });
};
