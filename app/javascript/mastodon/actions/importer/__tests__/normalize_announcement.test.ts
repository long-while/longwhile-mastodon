import { describe, expect, it } from 'vitest';

import { normalizeAnnouncement } from '../normalizer';

const announcement = (extra: Record<string, unknown>) => ({
  id: '1',
  content: '<p>본문</p>',
  emojis: [],
  ...extra,
});

describe('normalizeAnnouncement', () => {
  it('escapes the spoiler text into spoilerHtml', () => {
    const normal = normalizeAnnouncement(
      announcement({ spoiler_text: '<b>결말</b> & 스포' }),
    ) as { spoilerHtml: string };

    expect(normal.spoilerHtml).toBe('&lt;b&gt;결말&lt;/b&gt; &amp; 스포');
  });

  it('leaves spoilerHtml empty for an admin announcement', () => {
    const normal = normalizeAnnouncement(announcement({})) as {
      spoilerHtml: string;
    };

    expect(normal.spoilerHtml).toBe('');
  });
});
