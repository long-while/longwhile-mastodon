import { fireEvent, render, screen } from 'mastodon/test_helpers';

import { makePost } from '../__fixtures__/capture';
import { ThreadCaptureModal } from '../index';
import type { CapturePost } from '../model';
import type { CaptureThread } from '../use_capture_thread';

let thread: CaptureThread;
const run = vi.fn<
  (kind: string, job: { posts: CapturePost[] }, embed: boolean) => Promise<void>
>(() => Promise.resolve());

vi.mock('../use_capture_thread', () => ({
  useCaptureThread: () => thread,
}));

vi.mock('../use_capture_export', () => ({
  useCaptureExport: () => ({
    busy: null,
    failed: false,
    result: null,
    run,
    share: vi.fn(),
    clearResult: vi.fn(),
  }),
}));

const ancestor = makePost('1');
const focused = makePost('2', { inReplyToId: '1' });
const answer = makePost('3', { inReplyToId: '2' });

const previewPostIds = () => {
  const frame = document.querySelector<HTMLIFrameElement>(
    '.thread-capture-modal__frame',
  );
  return Array.from(
    frame?.contentDocument?.querySelectorAll<HTMLElement>(
      '[data-capture-post]',
    ) ?? [],
  ).map((post) => post.dataset.capturePost);
};

const button = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name });

const savedPostIds = () =>
  run.mock.lastCall?.[1].posts.map((post) => post.id) ?? [];

beforeEach(() => {
  run.mockClear();
  thread = {
    loading: false,
    loadFailed: false,
    retry: vi.fn(),
    ancestorsIds: ['1'],
    descendantsIds: ['3'],
    posts: [ancestor, focused, answer],
  };
});

describe('<ThreadCaptureModal />', () => {
  it('is a task modal with the close button and both save buttons', () => {
    render(<ThreadCaptureModal statusId='2' onClose={vi.fn()} />);

    expect(
      screen.getByRole('dialog', { name: 'Capture conversation' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
    expect(button('Save PNG').disabled).toBe(false);
    expect(button('Save HTML').disabled).toBe(false);
  });

  it('previews and saves the whole thread by default', () => {
    render(<ThreadCaptureModal statusId='2' onClose={vi.fn()} />);

    expect(previewPostIds()).toEqual(['1', '2', '3']);

    fireEvent.click(screen.getByRole('button', { name: 'Save PNG' }));
    expect(run.mock.lastCall?.[0]).toBe('png');
    expect(savedPostIds()).toEqual(['1', '2', '3']);
  });

  it('stops at this post for "Up to this post"', () => {
    render(<ThreadCaptureModal statusId='2' onClose={vi.fn()} />);

    fireEvent.click(screen.getByLabelText('Up to this post'));
    expect(previewPostIds()).toEqual(['1', '2']);

    fireEvent.click(screen.getByRole('button', { name: 'Save HTML' }));
    expect(run.mock.lastCall?.[0]).toBe('html');
    expect(savedPostIds()).toEqual(['1', '2']);
  });

  it('lets each post be left out when choosing posts', () => {
    render(<ThreadCaptureModal statusId='2' onClose={vi.fn()} />);

    fireEvent.click(screen.getByLabelText('Choose posts'));
    const boxes = screen
      .getAllByRole('checkbox')
      .filter((box) => box.closest('.thread-capture-modal__picks'));
    const [first] = boxes;
    expect(boxes).toHaveLength(3);
    if (!first) throw new Error('no checkbox');

    fireEvent.click(first);
    expect(previewPostIds()).toEqual(['2', '3']);
  });

  it('cannot save when nothing is chosen', () => {
    render(<ThreadCaptureModal statusId='2' onClose={vi.fn()} />);

    fireEvent.click(screen.getByLabelText('Choose posts'));
    screen
      .getAllByRole('checkbox')
      .filter((box) => box.closest('.thread-capture-modal__picks'))
      .forEach((box) => fireEvent.click(box));

    expect(button('Save PNG').disabled).toBe(true);
    expect(screen.getByText('Choose at least one post.')).toBeTruthy();
  });

  it('warns once when the capture holds a direct message', () => {
    thread.posts = [ancestor, makePost('2', { visibility: 'direct' }), answer];
    render(<ThreadCaptureModal statusId='2' onClose={vi.fn()} />);

    expect(screen.getByText(/includes direct messages/)).toBeTruthy();
  });

  it('passes the anonymize option to the preview', () => {
    render(<ThreadCaptureModal statusId='2' onClose={vi.fn()} />);

    fireEvent.click(screen.getByLabelText('Hide names and handles'));

    const frame = document.querySelector<HTMLIFrameElement>(
      '.thread-capture-modal__frame',
    );
    const text = frame?.contentDocument?.body.textContent ?? '';
    expect(text).not.toContain('User 1');
    expect(text).toContain('A');
  });
});
