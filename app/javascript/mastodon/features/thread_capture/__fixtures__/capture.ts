import type { CapturePost } from '../model';
import type { CaptureLabels, CaptureTheme } from '../render';

export const theme: CaptureTheme = {
  background: '#ffffff',
  text: '#000000',
  dim: '#536471',
  border: '#eeeeee',
  link: '#1d9bf0',
  threadLine: '#d2d6d9',
  surface: '#f2f4f5',
};

export const labels: CaptureLabels = {
  contentHidden: '(내용 가림)',
  sensitiveMedia: '민감한 미디어',
  audio: '오디오',
  attachment: '첨부 파일',
  mediaOmitted: (count) => `미디어 ${count}개 생략`,
};

export const makePost = (
  id: string,
  overrides: Partial<CapturePost> = {},
): CapturePost => ({
  id,
  inReplyToId: null,
  account: {
    id: `acc-${id}`,
    url: `https://longwhile.test/@user${id}`,
    username: `user${id}`,
    acct: `user${id}`,
    displayNameHtml: `User ${id}`,
    avatarUrl: `https://longwhile.test/avatars/${id}.png`,
  },
  contentHtml: `<p>post ${id}</p>`,
  spoilerHtml: '',
  contentHidden: false,
  sensitive: false,
  createdAt: '2026-12-04T03:04:05.000Z',
  visibility: 'public',
  mentions: [],
  media: [],
  poll: null,
  ...overrides,
});
