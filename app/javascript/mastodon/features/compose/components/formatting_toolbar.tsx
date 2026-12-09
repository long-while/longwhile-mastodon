import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { defineMessages, useIntl } from 'react-intl';

import classNames from 'classnames';

import BoldIcon from '@/styles/bird-theme-svg/bold.svg?react';
import ItalicIcon from '@/styles/bird-theme-svg/italic.svg?react';
import PaintIcon from '@/styles/bird-theme-svg/paint.svg?react';
import StrikeIcon from '@/styles/bird-theme-svg/strikethrough.svg?react';
import ClearIcon from '@/styles/bird-theme-svg/typography-off.svg?react';
import UnderlineIcon from '@/styles/bird-theme-svg/underline.svg?react';
import { Icon } from 'mastodon/components/icon';
import type { IconProp } from 'mastodon/components/icon';
import { textColors } from 'mastodon/initial_state';

import type {
  ActiveMarks,
  InlineMark,
  TextSelectionEdit,
} from '../util/text_formatting';
import {
  applyTextColor,
  clearFormatting,
  getActiveMarks,
  starMarkBlocked,
  toggleMark,
} from '../util/text_formatting';
import { applySelectionEdit, getCaretRect } from '../util/textarea_selection';

import {
  ColorSheet,
  sheetHeightFor,
  useKeyboardHeightTracker,
} from './color_sheet';
import type { ColorOption } from './color_sheet';

const messages = defineMessages({
  toolbar: {
    id: 'compose_form.format.toolbar',
    defaultMessage: 'Text formatting',
  },
  textColor: {
    id: 'compose_form.format.text_color',
    defaultMessage: 'Text color',
  },
  bold: { id: 'compose_form.format.bold', defaultMessage: 'Bold' },
  italic: { id: 'compose_form.format.italic', defaultMessage: 'Italic' },
  underline: {
    id: 'compose_form.format.underline',
    defaultMessage: 'Underline',
  },
  strike: { id: 'compose_form.format.strike', defaultMessage: 'Strikethrough' },
  starBlocked: {
    id: 'compose_form.format.star_blocked',
    defaultMessage:
      'The selection has a stray asterisk (*), so bold and italic cannot be applied',
  },
  clear: {
    id: 'compose_form.format.clear',
    defaultMessage: 'Clear formatting',
  },
  colorDefault: {
    id: 'compose_form.format.color.default',
    defaultMessage: 'Default text',
  },
  close: { id: 'lightbox.close', defaultMessage: 'Close' },
});

const MARK_BUTTONS: {
  mark: InlineMark;
  icon: IconProp;
  label: 'bold' | 'italic' | 'underline' | 'strike';
  shortcut?: string;
}[] = [
  { mark: 'bold', icon: BoldIcon, label: 'bold', shortcut: 'B' },
  { mark: 'italic', icon: ItalicIcon, label: 'italic', shortcut: 'I' },
  { mark: 'underline', icon: UnderlineIcon, label: 'underline', shortcut: 'U' },
  { mark: 'strike', icon: StrikeIcon, label: 'strike' },
];

const SHORTCUT_MARKS: Partial<Record<string, InlineMark>> = {
  b: 'bold',
  i: 'italic',
  u: 'underline',
};

const GAP = 6;
const EDGE = 8;

interface Range {
  start: number;
  end: number;
}

interface RememberedRange extends Range {
  value: string;
}

type TextareaRef = React.RefObject<HTMLTextAreaElement | null>;
type DivRef = React.RefObject<HTMLDivElement | null>;
type Command = (text: string, start: number, end: number) => TextSelectionEdit;

const isMac = () => /Mac|iPhone|iPad/.test(navigator.userAgent);

const selectionKey = (el: HTMLTextAreaElement) =>
  `${el.selectionStart}:${el.selectionEnd}:${el.value}`;

const readRange = (
  el: HTMLTextAreaElement | null,
  dismissed: string | null,
): Range | null => {
  if (!el || el.disabled || document.activeElement !== el) return null;
  if (el.selectionStart === el.selectionEnd) return null;
  if (selectionKey(el) === dismissed) return null;

  return { start: el.selectionStart, end: el.selectionEnd };
};

type Listener = [
  EventTarget,
  string,
  EventListener,
  (boolean | AddEventListenerOptions)?,
];

const listenAll = (listeners: Listener[]) => {
  listeners.forEach(([target, name, handler, capture]) => {
    target.addEventListener(name, handler, capture);
  });

  return () => {
    listeners.forEach(([target, name, handler, capture]) => {
      target.removeEventListener(name, handler, capture);
    });
  };
};

const useTextareaSelection = (textareaRef: TextareaRef, toolbarRef: DivRef) => {
  const [range, setRange] = useState<Range | null>(null);
  const mouseDownRef = useRef(false);
  const dismissedRef = useRef<string | null>(null);

  const refresh = useCallback(() => {
    const next = mouseDownRef.current
      ? null
      : readRange(textareaRef.current, dismissedRef.current);

    setRange((prev) =>
      prev?.start === next?.start && prev?.end === next?.end ? prev : next,
    );
  }, [textareaRef]);

  const dismiss = useCallback(() => {
    const el = textareaRef.current;
    if (el) dismissedRef.current = selectionKey(el);
    setRange(null);
  }, [textareaRef]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    const handleDown = (e: Event) => {
      if ((e as PointerEvent).pointerType !== 'mouse') return;
      mouseDownRef.current = true;
      setRange(null);
    };
    const handleUp = () => {
      if (!mouseDownRef.current) return;
      mouseDownRef.current = false;
      requestAnimationFrame(refresh);
    };
    const handleBlur = (e: Event) => {
      const next = (e as FocusEvent).relatedTarget;
      if (next instanceof Node && toolbarRef.current?.contains(next)) return;
      setRange(null);
    };

    return listenAll([
      [el, 'pointerdown', handleDown],
      [el, 'keyup', refresh],
      [el, 'select', refresh],
      [el, 'input', refresh],
      [el, 'blur', handleBlur],
      [window, 'pointerup', handleUp],
      [window, 'pointercancel', handleUp],
      [document, 'selectionchange', refresh],
    ]);
  }, [textareaRef, toolbarRef, refresh]);

  return { range, refresh, dismiss };
};

const restoreRange = (
  el: HTMLTextAreaElement,
  remembered: RememberedRange | null | undefined,
) => {
  if (!remembered || remembered.value !== el.value) return;

  if (document.activeElement !== el) el.focus({ preventScroll: true });
  el.setSelectionRange(remembered.start, remembered.end);
};

const useFormattingCommand = (textareaRef: TextareaRef, refresh: () => void) =>
  useCallback(
    (command: Command, remembered?: RememberedRange | null) => {
      const el = textareaRef.current;
      if (!el || el.disabled) return;

      restoreRange(el, remembered);
      if (el.selectionStart === el.selectionEnd) return;

      applySelectionEdit(
        el,
        command(el.value, el.selectionStart, el.selectionEnd),
      );
      refresh();
    },
    [textareaRef, refresh],
  );

const useTouchActivation = (nodeRef: DivRef, visible: boolean) => {
  useEffect(() => {
    const node = nodeRef.current;
    if (!visible || !node) return;

    const handleStart = (e: Event) => {
      e.preventDefault();
    };
    const handleEnd = (e: Event) => {
      e.preventDefault();

      const { target, changedTouches } = e as TouchEvent;
      const button =
        target instanceof Element ? target.closest('button') : null;
      const touch = changedTouches[0];
      if (!button || !node.contains(button) || !touch) return;

      const hit = document.elementFromPoint(touch.clientX, touch.clientY);
      if (hit && button.contains(hit)) button.click();
    };

    return listenAll([
      [node, 'touchstart', handleStart, { passive: false }],
      [node, 'touchend', handleEnd, { passive: false }],
    ]);
  }, [nodeRef, visible]);
};

const useFormattingKeys = (
  textareaRef: TextareaRef,
  visible: boolean,
  run: (command: Command) => void,
  dismiss: () => void,
) => {
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && visible) {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
        return;
      }

      const mark = SHORTCUT_MARKS[e.key.toLowerCase()];
      const modifier = isMac() ? e.metaKey : e.ctrlKey;
      const empty = el.selectionStart === el.selectionEnd;
      if (!mark || !modifier || e.altKey || e.shiftKey || empty) return;

      e.preventDefault();
      run((text, start, end) => toggleMark(text, start, end, mark));
    };

    el.addEventListener('keydown', handleKeyDown);
    return () => {
      el.removeEventListener('keydown', handleKeyDown);
    };
  }, [textareaRef, visible, run, dismiss]);
};

const visibleBottom = () => {
  const viewport = window.visualViewport;
  return viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
};

const isCoarsePointer = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(pointer: coarse)').matches;

const visibleTop = () => window.visualViewport?.offsetTop ?? 0;

const toolbarTop = (el: HTMLTextAreaElement, range: Range, height: number) => {
  const below = getCaretRect(el, range.end).bottom + GAP;
  const above = getCaretRect(el, range.start).top - height - GAP;

  if (isCoarsePointer()) {
    return above >= visibleTop() + EDGE ? above : below;
  }

  return below + height > visibleBottom() - EDGE ? above : below;
};

const dockToolbar = (
  node: HTMLElement,
  el: HTMLTextAreaElement,
  range: Range,
) => {
  const { height } = node.getBoundingClientRect();
  const top = visibleBottom() - height - EDGE;
  const caretEnd = getCaretRect(el, range.end);
  const box = el.getBoundingClientRect();
  const offscreen = caretEnd.bottom < box.top || caretEnd.top > box.bottom;
  const covered = caretEnd.bottom + GAP - top;

  node.classList.add('compose-format-toolbar--docked');
  node.style.left = `${EDGE}px`;
  node.style.top = `${top}px`;
  node.style.visibility = offscreen ? 'hidden' : '';

  if (!offscreen && covered > 0) window.scrollBy(0, covered);
};

const placeToolbar = (
  node: HTMLElement,
  el: HTMLTextAreaElement,
  range: Range,
) => {
  if (isCoarsePointer()) {
    dockToolbar(node, el, range);
    return;
  }

  node.classList.remove('compose-format-toolbar--docked');
  const caretEnd = getCaretRect(el, range.end);
  const { width, height } = node.getBoundingClientRect();
  const maxLeft = window.innerWidth - width - EDGE;
  const top = toolbarTop(el, range, height);

  const box = el.getBoundingClientRect();
  const offscreen = caretEnd.bottom < box.top || caretEnd.top > box.bottom;

  node.style.left = `${Math.max(EDGE, Math.min(caretEnd.left + GAP, maxLeft))}px`;
  node.style.top = `${Math.max(EDGE, top)}px`;
  node.style.visibility = offscreen ? 'hidden' : '';
};

const usePlacement = (
  nodeRef: DivRef,
  textareaRef: TextareaRef,
  range: Range | null,
  colorOpen: boolean,
) => {
  const place = useCallback(() => {
    const node = nodeRef.current;
    const el = textareaRef.current;
    if (node && el && range) placeToolbar(node, el, range);
  }, [nodeRef, textareaRef, range]);

  useLayoutEffect(place, [place, colorOpen]);

  useEffect(() => {
    if (!range) return;

    const listeners: Listener[] = [
      [window, 'resize', place],
      [document, 'scroll', place, true],
    ];
    if (window.visualViewport) {
      listeners.push([window.visualViewport, 'resize', place]);
    }

    return listenAll(listeners);
  }, [range, place]);
};

const useColorOptions = (): ColorOption[] => {
  const intl = useIntl();

  return [
    {
      id: 'default',
      hex: null,
      label: intl.formatMessage(messages.colorDefault),
    },
    ...textColors.map((color, index) => ({
      id: `${index}-${color.hex}`,
      hex: color.hex,
      label: color.name,
    })),
  ];
};

const ColorPanel: React.FC<{
  options: ColorOption[];
  active: string | null;
  onPick: (hex: string | null) => void;
}> = ({ options, active, onPick }) => {
  const intl = useIntl();

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      onPick(e.currentTarget.dataset.hex ?? null);
    },
    [onPick],
  );

  return (
    <div
      className='compose-format-toolbar__colors'
      role='group'
      aria-label={intl.formatMessage(messages.textColor)}
    >
      {options.map((option) => (
        <button
          key={option.id}
          type='button'
          className={classNames('compose-format-toolbar__color', {
            'compose-format-toolbar__color--active': option.hex === active,
          })}
          aria-pressed={option.hex === active}
          data-hex={option.hex ?? undefined}
          onClick={handleClick}
        >
          <span
            className='compose-format-toolbar__swatch'
            style={option.hex ? { color: `#${option.hex}` } : undefined}
            aria-hidden='true'
          >
            A
          </span>
          {option.label}
        </button>
      ))}
    </div>
  );
};

export type BlockedMarks = Partial<Record<InlineMark, boolean>>;

const MarkButtons: React.FC<{
  marks: ActiveMarks;
  blocked: BlockedMarks;
  onMark: (mark: InlineMark) => void;
}> = ({ marks, blocked, onMark }) => {
  const intl = useIntl();
  const modifier = isMac() ? '⌘' : 'Ctrl+';

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const mark = e.currentTarget.dataset.mark as InlineMark | undefined;
      if (mark && !blocked[mark]) onMark(mark);
    },
    [onMark, blocked],
  );

  return MARK_BUTTONS.map(({ mark, icon, label, shortcut }) => {
    const text = intl.formatMessage(messages[label]);
    const isBlocked = blocked[mark] === true;
    const hint = shortcut ? `${text} (${modifier}${shortcut})` : text;

    return (
      <button
        key={mark}
        type='button'
        className={classNames('compose-format-toolbar__button', {
          'compose-format-toolbar__button--active': marks[mark],
          'compose-format-toolbar__button--blocked': isBlocked,
        })}
        title={isBlocked ? intl.formatMessage(messages.starBlocked) : hint}
        aria-label={text}
        aria-pressed={marks[mark]}
        aria-disabled={isBlocked || undefined}
        data-mark={mark}
        onClick={handleClick}
      >
        <Icon id={`format-${mark}`} icon={icon} />
      </button>
    );
  });
};

const ToolbarRow: React.FC<{
  marks: ActiveMarks;
  blocked: BlockedMarks;
  colorOpen: boolean;
  onToggleColor: () => void;
  onMark: (mark: InlineMark) => void;
  onClear: () => void;
}> = ({ marks, blocked, colorOpen, onToggleColor, onMark, onClear }) => {
  const intl = useIntl();

  return (
    <div className='compose-format-toolbar__row'>
      <button
        type='button'
        className={classNames('compose-format-toolbar__button', {
          'compose-format-toolbar__button--active': colorOpen,
        })}
        title={intl.formatMessage(messages.textColor)}
        aria-label={intl.formatMessage(messages.textColor)}
        aria-expanded={colorOpen}
        onClick={onToggleColor}
      >
        <Icon
          id='format-color'
          icon={PaintIcon}
          style={
            marks.color && !colorOpen ? { color: `#${marks.color}` } : undefined
          }
        />
      </button>

      <MarkButtons marks={marks} blocked={blocked} onMark={onMark} />

      <button
        type='button'
        className='compose-format-toolbar__button'
        title={intl.formatMessage(messages.clear)}
        aria-label={intl.formatMessage(messages.clear)}
        onClick={onClear}
      >
        <Icon id='format-clear' icon={ClearIcon} />
      </button>
    </div>
  );
};

const keepSelection = (e: React.SyntheticEvent) => {
  e.preventDefault();
};

type Run = (command: Command, remembered?: RememberedRange | null) => void;

const useToolbarHandlers = (
  run: Run,
  rememberedRef: React.RefObject<RememberedRange | null>,
) => ({
  handleMark: useCallback(
    (mark: InlineMark) => {
      run((t, s, e) => toggleMark(t, s, e, mark), rememberedRef.current);
    },
    [run, rememberedRef],
  ),
  handleClear: useCallback(() => {
    run(clearFormatting, rememberedRef.current);
  }, [run, rememberedRef]),
  handlePick: useCallback(
    (hex: string | null) => {
      run((t, s, e) => applyTextColor(t, s, e, hex), rememberedRef.current);
    },
    [run, rememberedRef],
  ),
});

const blockedMarks = (text: string, range: Range): BlockedMarks => ({
  bold: starMarkBlocked(text, range.start, range.end, 'bold'),
  italic: starMarkBlocked(text, range.start, range.end, 'italic'),
});

interface FloatingToolbarProps {
  nodeRef: React.RefObject<HTMLDivElement>;
  label: string;
  marks: ActiveMarks;
  blocked: BlockedMarks;
  colorOpen: boolean;
  colorOptions: ColorOption[];
  onToggleColor: () => void;
  onMark: (mark: InlineMark) => void;
  onClear: () => void;
  onPickColor: (hex: string | null) => void;
}

const FloatingToolbar: React.FC<FloatingToolbarProps> = ({
  nodeRef,
  label,
  marks,
  blocked,
  colorOpen,
  colorOptions,
  onToggleColor,
  onMark,
  onClear,
  onPickColor,
}) =>
  createPortal(
    <div
      ref={nodeRef}
      className='dropdown-menu compose-format-toolbar'
      role='toolbar'
      aria-label={label}
      onPointerDown={keepSelection}
      onMouseDown={keepSelection}
    >
      <ToolbarRow
        marks={marks}
        blocked={blocked}
        colorOpen={colorOpen}
        onToggleColor={onToggleColor}
        onMark={onMark}
        onClear={onClear}
      />
      {colorOpen && (
        <ColorPanel
          options={colorOptions}
          active={marks.color}
          onPick={onPickColor}
        />
      )}
    </div>,
    document.body,
  );

const isNarrowScreen = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(max-width: 759px)').matches;

const isSheetMode = () => isCoarsePointer() || isNarrowScreen();

interface SheetState {
  height: number;
  active: string | null;
}

const ensureFocus = (el: HTMLTextAreaElement) => {
  if (document.activeElement !== el) el.focus({ preventScroll: true });
};

const useColorSheet = (
  textareaRef: TextareaRef,
  rememberedRef: React.MutableRefObject<RememberedRange | null>,
  onPick: (hex: string | null) => void,
) => {
  const [sheet, setSheet] = useState<SheetState | null>(null);

  const open = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;

    if (
      document.activeElement === el &&
      el.selectionStart !== el.selectionEnd
    ) {
      rememberedRef.current = {
        start: el.selectionStart,
        end: el.selectionEnd,
        value: el.value,
      };
    }

    const remembered = rememberedRef.current;
    if (!remembered || remembered.value !== el.value) return;

    const height = sheetHeightFor(el);
    const { color } = getActiveMarks(
      el.value,
      remembered.start,
      remembered.end,
    );
    setSheet({ height, active: color });
    el.blur();
  }, [textareaRef, rememberedRef]);

  const close = useCallback(() => {
    setSheet(null);

    const el = textareaRef.current;
    if (!el) return;
    restoreRange(el, rememberedRef.current);
    ensureFocus(el);
  }, [textareaRef, rememberedRef]);

  const pick = useCallback(
    (hex: string | null) => {
      onPick(hex);
      setSheet(null);

      const el = textareaRef.current;
      if (el) ensureFocus(el);
    },
    [onPick, textareaRef],
  );

  return { sheet, open, close, pick };
};

export const FormattingToolbar: React.FC<{ textareaRef: TextareaRef }> = ({
  textareaRef,
}) => {
  const intl = useIntl();
  const nodeRef = useRef<HTMLDivElement>(null);
  const { range, refresh, dismiss } = useTextareaSelection(
    textareaRef,
    nodeRef,
  );
  const [colorOpenFor, setColorOpenFor] = useState<Range | null>(null);
  const colorOpen = range !== null && colorOpenFor === range;
  const run = useFormattingCommand(textareaRef, refresh);
  const rememberedRef = useRef<RememberedRange | null>(null);
  const { handleMark, handleClear, handlePick } = useToolbarHandlers(
    run,
    rememberedRef,
  );
  const colorOptions = useColorOptions();
  const colorSheet = useColorSheet(textareaRef, rememberedRef, handlePick);
  const openSheet = colorSheet.open;

  useEffect(() => {
    const el = textareaRef.current;
    if (range && el) rememberedRef.current = { ...range, value: el.value };
  }, [range, textareaRef]);

  useFormattingKeys(textareaRef, range !== null, run, dismiss);
  usePlacement(nodeRef, textareaRef, range, colorOpen);
  useTouchActivation(nodeRef, range !== null);
  useKeyboardHeightTracker(textareaRef);

  const handleToggleColor = useCallback(() => {
    if (isSheetMode()) {
      openSheet();
      return;
    }
    setColorOpenFor((open) => (open === range ? null : range));
  }, [range, openSheet]);
  const handlePickAndClose = useCallback(
    (hex: string | null) => {
      handlePick(hex);
      setColorOpenFor(null);
    },
    [handlePick],
  );

  const el = textareaRef.current;
  const marks =
    range && el ? getActiveMarks(el.value, range.start, range.end) : null;

  return (
    <>
      {range && el && marks && (
        <FloatingToolbar
          nodeRef={nodeRef}
          label={intl.formatMessage(messages.toolbar)}
          marks={marks}
          blocked={blockedMarks(el.value, range)}
          colorOpen={colorOpen}
          colorOptions={colorOptions}
          onToggleColor={handleToggleColor}
          onMark={handleMark}
          onClear={handleClear}
          onPickColor={handlePickAndClose}
        />
      )}
      {colorSheet.sheet && (
        <ColorSheet
          options={colorOptions}
          active={colorSheet.sheet.active}
          height={colorSheet.sheet.height}
          title={intl.formatMessage(messages.textColor)}
          closeLabel={intl.formatMessage(messages.close)}
          onPick={colorSheet.pick}
          onClose={colorSheet.close}
        />
      )}
    </>
  );
};
