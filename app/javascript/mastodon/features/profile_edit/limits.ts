export const PROFILE_LIMITS = {
  displayName: 40,
  note: 500,
  fieldCount: 4,
  fieldText: 255,
  avatarBytes: 8 * 1024 * 1024,
  headerBytes: 8 * 1024 * 1024,
} as const;

export const PROFILE_IMAGE_TYPES: readonly string[] = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
];

export type ImageProblem = 'type' | 'size';

export const checkProfileImage = (
  file: File,
  maxBytes: number,
): ImageProblem | null => {
  if (!PROFILE_IMAGE_TYPES.includes(file.type)) return 'type';
  if (file.size > maxBytes) return 'size';
  return null;
};

export const formatMegabytes = (bytes: number): string =>
  `${Math.round(bytes / (1024 * 1024))}MB`;
