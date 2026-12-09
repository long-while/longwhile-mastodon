import { useRef } from 'react';

import { act, fireEvent, screen } from '@testing-library/react';

import { render } from 'mastodon/test_helpers';

import { FormattingToolbar } from '../formatting_toolbar';

vi.mock('mastodon/initial_state', () => ({
  textColors: [
    { name: '빨간색 텍스트', hex: 'cf5148' },
    { name: '파란색 텍스트', hex: '387dc9' },
  ],
}));

const Harness: React.FC<{ initial: string }> = ({ initial }) => {
  const ref = useRef<HTMLTextAreaElement>(null);

  return (
    <>
      <textarea ref={ref} defaultValue={initial} aria-label='post' />
      <FormattingToolbar textareaRef={ref} />
    </>
  );
};

const setup = (initial: string, start: number, end: number) => {
  render(<Harness initial={initial} />);
  const textarea = screen.getByLabelText<HTMLTextAreaElement>('post');

  act(() => {
    textarea.focus();
    textarea.setSelectionRange(start, end);
    document.dispatchEvent(new Event('selectionchange'));
  });

  return textarea;
};

describe('FormattingToolbar', () => {
  it('stays hidden while nothing is selected', () => {
    setup('hello', 2, 2);
    expect(screen.queryByRole('toolbar')).toBeNull();
  });

  it('appears for a selection and wraps it', () => {
    const textarea = setup('hello world', 6, 11);

    expect(screen.queryByRole('toolbar')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Bold' }));

    expect(textarea.value).toBe('hello **world**');
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([8, 13]);
    expect(
      screen.getByRole('button', { name: 'Bold' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('picks a palette color and closes the panel', () => {
    const textarea = setup('hi', 0, 2);

    fireEvent.click(screen.getByRole('button', { name: 'Text color' }));
    fireEvent.click(screen.getByRole('button', { name: /빨간색 텍스트/ }));

    expect(textarea.value).toBe('[color:cf5148]hi[/color]');
    expect(screen.queryByRole('button', { name: /빨간색 텍스트/ })).toBeNull();
  });

  it('toggles with the keyboard shortcut', () => {
    const textarea = setup('hi', 0, 2);

    fireEvent.keyDown(textarea, { key: 'u', ctrlKey: true, metaKey: true });

    expect(textarea.value).toBe('[u]hi[/u]');
  });

  it('closes on Escape without blurring the textarea', () => {
    const textarea = setup('hi', 0, 2);

    fireEvent.keyDown(textarea, { key: 'Escape' });

    expect(screen.queryByRole('toolbar')).toBeNull();
    expect(document.activeElement).toBe(textarea);
  });

  it('applies to the remembered selection even if it collapsed before the tap', () => {
    const textarea = setup('hello world', 6, 11);
    const bold = screen.getByRole('button', { name: 'Bold' });

    textarea.setSelectionRange(11, 11);
    fireEvent.click(bold);

    expect(textarea.value).toBe('hello **world**');
    expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([8, 13]);
  });

  it('keeps the selection on touch and presses the button on touchend', () => {
    const textarea = setup('hello world', 6, 11);
    const bold = screen.getByRole('button', { name: 'Bold' });
    const toolbar = screen.getByRole('toolbar');
    document.elementFromPoint = () => bold;

    const start = new Event('touchstart', { bubbles: true, cancelable: true });
    toolbar.dispatchEvent(start);
    expect(start.defaultPrevented).toBe(true);

    const end = Object.assign(
      new Event('touchend', { bubbles: true, cancelable: true }),
      { changedTouches: [{ clientX: 1, clientY: 1 }] },
    );
    act(() => {
      bold.dispatchEvent(end);
    });

    expect(textarea.value).toBe('hello **world**');
  });

  it('docks above the keyboard on a touch screen', () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query === '(pointer: coarse)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    try {
      setup('hello world', 6, 11);
      const toolbar = screen.getByRole('toolbar');

      expect(toolbar.classList.contains('compose-format-toolbar--docked')).toBe(
        true,
      );
      expect(toolbar.style.left).toBe('8px');
    } finally {
      window.matchMedia = original;
    }
  });

  it('floats next to the selection with a mouse', () => {
    const toolbar = (setup('hello world', 6, 11), screen.getByRole('toolbar'));

    expect(toolbar.classList.contains('compose-format-toolbar--docked')).toBe(
      false,
    );
  });

  it('blocks bold for a stray asterisk and says why', () => {
    const textarea = setup('2*3', 0, 3);
    const bold = screen.getByRole('button', { name: 'Bold' });

    expect(bold.getAttribute('aria-disabled')).toBe('true');
    expect(bold.getAttribute('title')).toMatch(/asterisk/);

    fireEvent.click(bold);
    expect(textarea.value).toBe('2*3');
  });

  it('hides when the textarea loses focus', () => {
    const textarea = setup('hi', 0, 2);

    act(() => {
      textarea.blur();
    });

    expect(screen.queryByRole('toolbar')).toBeNull();
  });

  describe('on a touch screen', () => {
    const original = window.matchMedia;

    beforeEach(() => {
      window.matchMedia = ((query: string) => ({
        matches: query === '(pointer: coarse)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })) as unknown as typeof window.matchMedia;
    });

    afterEach(() => {
      window.matchMedia = original;
    });

    const openSheet = (initial: string, start: number, end: number) => {
      const textarea = setup(initial, start, end);
      fireEvent.click(screen.getByRole('button', { name: 'Text color' }));
      return textarea;
    };

    it('docks the panel and puts the keyboard away', () => {
      const textarea = openSheet('hi', 0, 2);

      expect(screen.getByRole('dialog', { name: 'Text color' })).not.toBeNull();
      expect(screen.queryByRole('group', { name: 'Text color' })).toBeNull();
      expect(document.activeElement).not.toBe(textarea);
      expect(
        screen.getByRole('button', { name: /빨간색 텍스트/ }),
      ).not.toBeNull();
    });

    it('applies the colour to the remembered range and refocuses', () => {
      const textarea = openSheet('hello world', 6, 11);

      fireEvent.click(screen.getByRole('button', { name: /파란색 텍스트/ }));

      expect(textarea.value).toBe('hello [color:387dc9]world[/color]');
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(textarea);
    });

    it('closes with the X button and refocuses with the selection back', () => {
      const textarea = openSheet('hello world', 6, 11);

      fireEvent.click(screen.getByRole('button', { name: 'Close' }));

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(textarea);
      expect([textarea.selectionStart, textarea.selectionEnd]).toEqual([6, 11]);
      expect(textarea.value).toBe('hello world');
    });

    it('closes when the backdrop is tapped', () => {
      const textarea = openSheet('hi', 0, 2);

      const backdrop = document.querySelector('.compose-color-sheet__backdrop');
      expect(backdrop).not.toBeNull();
      if (backdrop) fireEvent.click(backdrop);

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(textarea);
    });

    it('closes on Escape', () => {
      const textarea = openSheet('hi', 0, 2);

      fireEvent.keyDown(document, { key: 'Escape' });

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(textarea);
    });
  });

  it('keeps the inline popover on desktop', () => {
    setup('hi', 0, 2);
    fireEvent.click(screen.getByRole('button', { name: 'Text color' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('group', { name: 'Text color' })).not.toBeNull();
  });
});
