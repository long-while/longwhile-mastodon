import { useCallback, useState } from 'react';

import type { CaptureJob } from './pipeline';
import type { DeliveryResult } from './save';
import { canShareFiles, deliverFiles, shareFiles } from './save';

export type CaptureKind = 'png' | 'html';

export interface CaptureResultState {
  files: File[];
  shareable: boolean;
}

const createFiles = async (
  kind: CaptureKind,
  job: CaptureJob,
  embedImages: boolean,
): Promise<File[]> => {
  const pipeline = await import('./pipeline');

  if (kind === 'png') return pipeline.createPngFiles(job);

  return [await pipeline.createHtmlFile(job, { embedImages })];
};

const finishedResults: DeliveryResult[] = ['downloaded', 'shared'];

export const useCaptureExport = (onDone: () => void) => {
  const [busy, setBusy] = useState<CaptureKind | null>(null);
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<CaptureResultState | null>(null);

  const handleDelivery = useCallback(
    (files: File[], delivery: DeliveryResult) => {
      if (finishedResults.includes(delivery)) {
        onDone();
        return;
      }
      if (delivery === 'cancelled') return;

      setResult({ files, shareable: canShareFiles(files) });
    },
    [onDone],
  );

  const run = useCallback(
    async (kind: CaptureKind, job: CaptureJob, embedImages: boolean) => {
      setBusy(kind);
      setFailed(false);

      try {
        const files = await createFiles(kind, job, embedImages);
        handleDelivery(files, await deliverFiles(files));
      } catch (error) {
        console.error('Thread capture failed', {
          statusId: job.statusId,
          kind,
          posts: job.posts.length,
          error,
        });
        setFailed(true);
      } finally {
        setBusy(null);
      }
    },
    [handleDelivery],
  );

  const share = useCallback(async () => {
    if (!result) return;

    const delivery = await shareFiles(result.files);
    if (finishedResults.includes(delivery)) onDone();
  }, [result, onDone]);

  const clearResult = useCallback(() => {
    setResult(null);
  }, []);

  return { busy, failed, result, run, share, clearResult };
};
