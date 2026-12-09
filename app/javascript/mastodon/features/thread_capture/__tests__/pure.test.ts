import { makePost } from '../__fixtures__/capture';
import { aliasLabel, buildAliasTable } from '../anonymize';
import { captureFileName } from '../filename';
import { selectCaptureIds, threadOrder } from '../range';
import {
  MAX_CANVAS_AREA,
  MAX_CANVAS_SIDE,
  maxPageHeight,
  pageScale,
  planPages,
  stripInvalidXmlChars,
} from '../rasterize';

describe('selectCaptureIds', () => {
  const thread = {
    ancestorsIds: ['1', '2'],
    statusId: '3',
    descendantsIds: ['4', '5'],
  };

  it('takes the whole thread in screen order', () => {
    expect(selectCaptureIds({ ...thread, range: 'thread' })).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ]);
  });

  it('stops at this post for "up to this post"', () => {
    expect(selectCaptureIds({ ...thread, range: 'upto' })).toEqual([
      '1',
      '2',
      '3',
    ]);
  });

  it('keeps thread order for picked posts, whatever order they were picked in', () => {
    expect(
      selectCaptureIds({
        ...thread,
        range: 'custom',
        picked: new Set(['5', '1', '3']),
      }),
    ).toEqual(['1', '3', '5']);
  });

  it('picks nothing in custom mode without a selection', () => {
    expect(selectCaptureIds({ ...thread, range: 'custom' })).toEqual([]);
  });

  it('never repeats a post that shows up twice in the context', () => {
    expect(
      threadOrder({
        ancestorsIds: ['1', '3'],
        statusId: '3',
        descendantsIds: ['4', '4'],
      }),
    ).toEqual(['1', '3', '4']);
  });
});

describe('anonymize', () => {
  it('labels A..Z and then AA, AB', () => {
    expect([0, 1, 25, 26, 27, 51, 52].map(aliasLabel)).toEqual([
      'A',
      'B',
      'Z',
      'AA',
      'AB',
      'AZ',
      'BA',
    ]);
  });

  it('gives authors letters in order of appearance and reuses them for their profile URL', () => {
    const first = makePost('1');
    const second = makePost('2');
    const again = makePost('3', { account: first.account });
    const table = buildAliasTable([first, second, again]);

    expect(table.labelFor(first.account.id)).toBe('A');
    expect(table.labelFor(second.account.id)).toBe('B');
    expect(table.labelFor(first.account.url)).toBe('A');
  });

  it('labels people who are only mentioned after every author', () => {
    const post = makePost('1', {
      mentions: [
        { id: 'acc-9', url: 'https://longwhile.test/@nine', acct: 'nine' },
      ],
    });
    const reply = makePost('2');
    const table = buildAliasTable([post, reply]);

    expect(table.labelFor('acc-2')).toBe('B');
    expect(table.labelFor('https://longwhile.test/@nine')).toBe('C');
  });
});

describe('captureFileName', () => {
  it('names a single capture after the post', () => {
    expect(captureFileName('113', 'png')).toBe('longwhile-thread-113.png');
    expect(captureFileName('113', 'html')).toBe('longwhile-thread-113.html');
  });

  it('numbers pages only when there is more than one', () => {
    expect(captureFileName('113', 'png', { index: 0, total: 1 })).toBe(
      'longwhile-thread-113.png',
    );
    expect(captureFileName('113', 'png', { index: 1, total: 3 })).toBe(
      'longwhile-thread-113-2.png',
    );
  });

  it('drops characters that do not belong in a file name', () => {
    expect(captureFileName('../1/2', 'png')).toBe('longwhile-thread-12.png');
  });
});

describe('page planning', () => {
  it('keeps one page inside the iOS canvas area at 2x', () => {
    const height = maxPageHeight(600);

    expect(600 * 2 * (height * 2)).toBeLessThanOrEqual(MAX_CANVAS_AREA);
    expect(height * 2).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(height).toBeGreaterThan(5000);
  });

  it('breaks between posts and counts the page chrome on every page', () => {
    expect(planPages([400, 400, 400, 400], 1000, 100)).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it('gives a post taller than a page a page of its own', () => {
    expect(planPages([100, 5000, 100], 1000)).toEqual([[0], [1], [2]]);
  });

  it('lowers the scale only when a page would not fit', () => {
    expect(pageScale(600, 1000)).toBe(2);

    const scale = pageScale(600, 20000);
    expect(scale).toBeLessThan(2);
    expect(600 * scale * (20000 * scale)).toBeLessThanOrEqual(MAX_CANVAS_AREA);
    expect(20000 * scale).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
  });
});

describe('stripInvalidXmlChars', () => {
  it('drops characters XML cannot carry but keeps tabs, newlines, Korean and emoji', () => {
    const text = `가\u0000나\u0008\t다\n라\uFFFF😀\uD800끝\uDC00`;

    expect(stripInvalidXmlChars(text)).toBe('가나\t다\n라😀끝');
  });
});
