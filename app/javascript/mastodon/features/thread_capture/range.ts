export type CaptureRange = 'thread' | 'upto' | 'custom';

interface CaptureIdsInput {
  ancestorsIds: readonly string[];
  statusId: string;
  descendantsIds: readonly string[];
  range: CaptureRange;
  picked?: ReadonlySet<string>;
}

const unique = (ids: readonly string[]) => Array.from(new Set(ids));

export const threadOrder = ({
  ancestorsIds,
  statusId,
  descendantsIds,
}: Omit<CaptureIdsInput, 'range' | 'picked'>): string[] =>
  unique([...ancestorsIds, statusId, ...descendantsIds]);

export const selectCaptureIds = (input: CaptureIdsInput): string[] => {
  const { ancestorsIds, statusId, range, picked } = input;

  if (range === 'upto') {
    return unique([...ancestorsIds, statusId]);
  }

  const all = threadOrder(input);

  if (range === 'custom') {
    return all.filter((id) => picked?.has(id));
  }

  return all;
};
