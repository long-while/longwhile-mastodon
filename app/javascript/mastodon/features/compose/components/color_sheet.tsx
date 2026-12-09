import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

import classNames from 'classnames';

import CloseIcon from '@/material-icons/400-24px/close.svg?react';
import { Icon } from 'mastodon/components/icon';

export interface ColorOption {
  id: string;
  hex: string | null;
  label: string;
}

const MIN_HEIGHT = 280;
const KEYBOARD_THRESHOLD = 100;

let lastKeyboardHeight = 0;

const measureKeyboard = (el: HTMLTextAreaElement | null) => {
  const viewport = window.visualViewport;
  if (!viewport || !el || document.activeElement !== el) return;

  const height = window.innerHeight - viewport.height;
  if (height > KEYBOARD_THRESHOLD) lastKeyboardHeight = height;
};

export const useKeyboardHeightTracker = (
  textareaRef: React.RefObject<HTMLTextAreaElement | null>,
) => {
  useEffect(() => {
    const el = textareaRef.current;
    const viewport = window.visualViewport;
    if (!el || !viewport) return;

    const handle = () => {
      measureKeyboard(el);
    };

    viewport.addEventListener('resize', handle);
    el.addEventListener('focus', handle);
    return () => {
      viewport.removeEventListener('resize', handle);
      el.removeEventListener('focus', handle);
    };
  }, [textareaRef]);
};

export const sheetHeightFor = (el: HTMLTextAreaElement | null) => {
  measureKeyboard(el);
  return Math.max(MIN_HEIGHT, lastKeyboardHeight);
};

interface ColorSheetProps {
  options: ColorOption[];
  active: string | null;
  height: number;
  title: string;
  closeLabel: string;
  onPick: (hex: string | null) => void;
  onClose: () => void;
}

const ColorTile: React.FC<{
  option: ColorOption;
  active: boolean;
  onPick: (hex: string | null) => void;
}> = ({ option, active, onPick }) => {
  const handleClick = useCallback(() => {
    onPick(option.hex);
  }, [onPick, option.hex]);

  return (
    <button
      type='button'
      className={classNames('compose-color-sheet__tile', {
        'compose-color-sheet__tile--active': active,
      })}
      aria-pressed={active}
      onClick={handleClick}
    >
      <span
        className='compose-color-sheet__glyph'
        style={option.hex ? { color: `#${option.hex}` } : undefined}
        aria-hidden='true'
      >
        가
      </span>
      <span className='compose-color-sheet__name'>{option.label}</span>
    </button>
  );
};

const useSheetKeys = (onClose: () => void) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [onClose]);
};

export const ColorSheet: React.FC<ColorSheetProps> = ({
  options,
  active,
  height,
  title,
  closeLabel,
  onPick,
  onClose,
}) => {
  const nodeRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    nodeRef.current?.style.setProperty(
      '--lw-color-sheet-height',
      `${height}px`,
    );
  }, [height]);

  useEffect(() => {
    nodeRef.current?.focus({ preventScroll: true });
  }, []);

  useSheetKeys(onClose);

  return createPortal(
    <>
      <div
        className='compose-color-sheet__backdrop'
        aria-hidden='true'
        onClick={onClose}
      />
      <div
        ref={nodeRef}
        className='compose-color-sheet'
        role='dialog'
        aria-label={title}
        tabIndex={-1}
      >
        <div className='compose-color-sheet__header'>
          <span className='compose-color-sheet__title'>{title}</span>
          <button
            type='button'
            className='compose-color-sheet__close'
            aria-label={closeLabel}
            title={closeLabel}
            onClick={onClose}
          >
            <Icon id='close' icon={CloseIcon} />
          </button>
        </div>

        <div className='compose-color-sheet__grid' role='group'>
          {options.map((option) => (
            <ColorTile
              key={option.id}
              option={option}
              active={option.hex === active}
              onPick={onPick}
            />
          ))}
        </div>
      </div>
    </>,
    document.body,
  );
};
