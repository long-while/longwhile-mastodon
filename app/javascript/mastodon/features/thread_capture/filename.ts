export type CaptureExtension = 'png' | 'html';

export const captureFileName = (
  statusId: string,
  extension: CaptureExtension,
  page?: { index: number; total: number },
): string => {
  const safeId = statusId.replace(/[^0-9A-Za-z_-]/g, '');
  const suffix = page && page.total > 1 ? `-${page.index + 1}` : '';

  return `longwhile-thread-${safeId}${suffix}.${extension}`;
};
