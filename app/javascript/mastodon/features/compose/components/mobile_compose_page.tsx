import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { defineMessages, useIntl } from 'react-intl';
import type { IntlShape } from 'react-intl';

import { useAppHistory } from 'mastodon/components/router';
import {
  attachComposeUnderlay,
  COMPOSE_SHEET_IN_EASE,
  COMPOSE_SHEET_IN_MS,
} from 'mastodon/features/ui/util/page_transition';
import { prefersReducedMotion } from 'mastodon/features/ui/util/tab_slide';
import type { RootState } from 'mastodon/store';
import { useAppSelector } from 'mastodon/store';
import { goBackInApp } from 'mastodon/utils/app_back';
import {
  finishComposeKeyboardHold,
  releaseComposeKeyboardProxy,
} from 'mastodon/utils/compose_keyboard';
import { mountKeyboardDebug } from 'mastodon/utils/keyboard_debug';
import {
  KEYBOARD_DOWN_EASE,
  KEYBOARD_DOWN_MS,
  KEYBOARD_UP_EASE,
  KEYBOARD_UP_MS,
  planKeyboardStep,
} from 'mastodon/utils/keyboard_motion';
import type { KeyboardFrame } from 'mastodon/utils/keyboard_motion';

export const COMPOSE_OPEN_CLASS = 'lw-compose-open';
const KEYBOARD_CLASS = 'lw-compose-page--keyboard';
const KEYBOARD_MIN_PX = 120;

export const isKeyboardShown = (layoutHeight: number, visualHeight: number): boolean =>
  layoutHeight - visualHeight > KEYBOARD_MIN_PX;

const messages = defineMessages({
  cancel: { id: 'compose_sheet.cancel', defaultMessage: 'Cancel' },
  titleNew: { id: 'compose_sheet.title.new', defaultMessage: 'New post' },
  titleReply: { id: 'compose_sheet.title.reply', defaultMessage: 'Reply to {name}' },
  titleEdit: { id: 'compose_sheet.title.edit', defaultMessage: 'Edit post' },
  titleEditScheduled: {
    id: 'compose_sheet.title.edit_scheduled',
    defaultMessage: 'Edit scheduled post',
  },
});

export type ComposeSheetMode = 'new' | 'reply' | 'edit' | 'edit_scheduled';

export interface ComposeSheetTitleInput {
  mode: ComposeSheetMode;
  replyName: string | null;
}

export const composeSheetTitle = (
  intl: IntlShape,
  { mode, replyName }: ComposeSheetTitleInput,
): string => {
  if (mode === 'edit') return intl.formatMessage(messages.titleEdit);
  if (mode === 'edit_scheduled') return intl.formatMessage(messages.titleEditScheduled);
  if (mode === 'reply' && replyName)
    return intl.formatMessage(messages.titleReply, { name: replyName });
  return intl.formatMessage(messages.titleNew);
};

const selectTitleInput = (state: RootState): ComposeSheetTitleInput => {
  const compose = state.compose;
  if (compose.get('id') !== null) return { mode: 'edit', replyName: null };
  if (compose.get('scheduled_status_id') !== null)
    return { mode: 'edit_scheduled', replyName: null };

  const replyId = compose.get('in_reply_to') as string | null;
  if (replyId === null) return { mode: 'new', replyName: null };

  const accountId = state.statuses.getIn([replyId, 'account']) as string | undefined;
  const account = accountId ? state.accounts.get(accountId) : undefined;
  const name = account ? account.display_name || account.username : null;
  return { mode: 'reply', replyName: name };
};

const useSheetTitle = (): string => {
  const intl = useIntl();
  const mode = useAppSelector((state) => selectTitleInput(state).mode);
  const replyName = useAppSelector((state) => selectTitleInput(state).replyName);
  return composeSheetTitle(intl, { mode, replyName });
};

export const translateYOf = (transform: string): number => {
  const values = /matrix(3d)?\(([^)]+)\)/.exec(transform);
  if (!values?.[2]) return 0;
  const parts = values[2].split(',').map((part) => Number.parseFloat(part));
  return (values[1] ? parts[13] : parts[5]) ?? 0;
};

const measureGaps = (page: HTMLElement, bar: HTMLElement) => {
  const had = page.classList.contains(KEYBOARD_CLASS);
  const read = (keyboard: boolean) => {
    page.classList.toggle(KEYBOARD_CLASS, keyboard);
    const style = getComputedStyle(bar);
    return (Number.parseFloat(style.bottom) || 0) + (Number.parseFloat(style.paddingBottom) || 0);
  };
  const gaps = { keyboard: read(true), none: read(false) };
  page.classList.toggle(KEYBOARD_CLASS, had);
  return gaps;
};

const useKeyboardFollow = (
  pageRef: React.RefObject<HTMLDivElement>,
  barRef: React.RefObject<HTMLDivElement>,
) => {
  useEffect(() => {
    const page = pageRef.current;
    const bar = barRef.current;
    const vv = window.visualViewport;
    if (!page || !bar || !vv) return undefined;

    const gaps = measureGaps(page, bar);
    let timer: ReturnType<typeof setTimeout> | null = null;

    const layout = (frame: KeyboardFrame, keyboard: boolean) => {
      page.style.setProperty('--lw-vv-height', `${frame.height}px`);
      page.classList.toggle(KEYBOARD_CLASS, keyboard);
    };
    const moveBar = (y: number, transition = 'none') => {
      bar.style.transition = transition;
      bar.style.transform = y ? `translate3d(0, ${y}px, 0)` : '';
    };

    let committed: KeyboardFrame = { height: window.innerHeight, gap: gaps.none };
    layout(committed, false);

    const apply = () => {
      const keyboard = isKeyboardShown(window.innerHeight, vv.height);
      page.style.setProperty('--lw-vv-top', keyboard ? `${vv.offsetTop}px` : '0px');
      const next: KeyboardFrame = {
        height: vv.height,
        gap: keyboard ? gaps.keyboard : gaps.none,
      };
      const offset = translateYOf(getComputedStyle(bar).transform);
      const step = planKeyboardStep(committed, offset, next);

      if (timer !== null) clearTimeout(timer);
      timer = null;

      if (step.kind === 'none') return;
      if (prefersReducedMotion()) {
        committed = next;
        layout(next, keyboard);
        moveBar(0);
        return;
      }

      if (step.kind === 'grow') {
        committed = next;
        layout(next, keyboard);
        moveBar(step.from);
        void bar.offsetHeight;
        moveBar(0, `transform ${KEYBOARD_DOWN_MS}ms ${KEYBOARD_DOWN_EASE}`);
        return;
      }

      moveBar(step.from);
      void bar.offsetHeight;
      moveBar(step.to, `transform ${KEYBOARD_UP_MS}ms ${KEYBOARD_UP_EASE}`);
      timer = setTimeout(() => {
        timer = null;
        committed = next;
        layout(next, keyboard);
        moveBar(0);
      }, KEYBOARD_UP_MS);
    };

    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);

    return () => {
      if (timer !== null) clearTimeout(timer);
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
    };
  }, [pageRef, barRef]);
};

const useSheetEntrance = (
  underlay: React.RefObject<HTMLDivElement>,
  sheet: React.RefObject<HTMLDivElement>,
  scrim: React.RefObject<HTMLDivElement>,
  bar: React.RefObject<HTMLDivElement>,
  pushed: boolean,
) => {
  useLayoutEffect(() => {
    attachComposeUnderlay(underlay.current);
    const sheetEl = sheet.current;
    const scrimEl = scrim.current;
    if (!pushed || !sheetEl || typeof sheetEl.animate !== 'function' || prefersReducedMotion()) {
      finishComposeKeyboardHold();
      return;
    }

    const timing = { duration: COMPOSE_SHEET_IN_MS, easing: COMPOSE_SHEET_IN_EASE };
    sheetEl
      .animate([{ translate: '0 100%' }, { translate: '0 0' }], timing)
      .finished.catch(() => undefined)
      .finally(finishComposeKeyboardHold);
    scrimEl?.animate([{ opacity: 0 }, { opacity: 1 }], timing);
    bar.current?.animate(
      [{ translate: `0 ${sheetEl.offsetHeight}px` }, { translate: '0 0' }],
      timing,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
};

export const MobileComposePage: React.FC<{
  children: (
    submitContainer: HTMLElement | null,
    accessoryContainer: HTMLElement | null,
  ) => React.ReactNode;
}> = ({ children }) => {
  const intl = useIntl();
  const history = useAppHistory();
  const pageRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const underlayRef = useRef<HTMLDivElement>(null);
  const [submitSlot, setSubmitSlot] = useState<HTMLDivElement | null>(null);
  const [accessorySlot, setAccessorySlot] = useState<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const setBar = useCallback((el: HTMLDivElement | null) => {
    barRef.current = el;
    setAccessorySlot(el);
  }, []);
  const [pushed] = useState(() => history.action === 'PUSH');
  const title = useSheetTitle();

  const handleClose = useCallback(() => {
    goBackInApp(history);
  }, [history]);

  useEffect(() => {
    document.body.classList.add(COMPOSE_OPEN_CLASS);
    if (window.scrollY !== 0) window.scrollTo(0, 0);
    const unmountDebug = mountKeyboardDebug();

    return () => {
      unmountDebug();
      document.body.classList.remove(COMPOSE_OPEN_CLASS);
      releaseComposeKeyboardProxy();
    };
  }, []);

  useSheetEntrance(underlayRef, sheetRef, scrimRef, barRef, pushed);
  useKeyboardFollow(pageRef, barRef);

  return (
    <div
      className='lw-compose-page'
      ref={pageRef}
      role='dialog'
      aria-modal='true'
      aria-label={title}
    >
      <div className='lw-compose-page__underlay' ref={underlayRef} aria-hidden />
      <div className='lw-compose-page__scrim' ref={scrimRef} aria-hidden />

      <div className='lw-compose-page__sheet' ref={sheetRef}>
        <div className='lw-compose-page__bar'>
          <button
            type='button'
            className='lw-compose-page__close'
            onClick={handleClose}
          >
            {intl.formatMessage(messages.cancel)}
          </button>
          <div className='lw-compose-page__submit' ref={setSubmitSlot} />
        </div>

        <div className='lw-compose-page__scroller'>
          {children(submitSlot, accessorySlot)}
        </div>
      </div>

      <div className='lw-compose-page__accessory' ref={setBar} />
    </div>
  );
};
