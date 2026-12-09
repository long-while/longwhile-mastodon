export type DeliveryResult =
  | 'downloaded'
  | 'shared'
  | 'cancelled'
  | 'needs-gesture'
  | 'fallback';

export const isAppleMobile = (): boolean => {
  if (typeof navigator === 'undefined') return false;

  const { userAgent, maxTouchPoints } = navigator;
  return (
    /iPad|iPhone|iPod/.test(userAgent) ||
    (userAgent.includes('Macintosh') && maxTouchPoints > 1)
  );
};

export const canShareFiles = (files: File[]): boolean => {
  if (typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function') return false;

  try {
    return navigator.canShare({ files });
  } catch {
    return false;
  }
};

const errorName = (error: unknown) =>
  error instanceof Error || error instanceof DOMException ? error.name : '';

export const shareFiles = async (files: File[]): Promise<DeliveryResult> => {
  try {
    await navigator.share({ files });
    return 'shared';
  } catch (error) {
    const name = errorName(error);
    if (name === 'AbortError') return 'cancelled';
    if (name === 'NotAllowedError') return 'needs-gesture';
    return 'fallback';
  }
};

const REVOKE_DELAY_MS = 60_000;

const downloadOne = (file: File) => {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, REVOKE_DELAY_MS);
};

const pause = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export const downloadFiles = async (files: File[]): Promise<void> => {
  for (const [index, file] of files.entries()) {
    if (index > 0) await pause(250);
    downloadOne(file);
  }
};

export const deliverFiles = async (files: File[]): Promise<DeliveryResult> => {
  if (!isAppleMobile()) {
    await downloadFiles(files);
    return 'downloaded';
  }

  if (!canShareFiles(files)) return 'fallback';

  return shareFiles(files);
};
