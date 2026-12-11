import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { FormattedMessage } from 'react-intl';

import { useAppHistory } from 'mastodon/components/router';
import {
  COMPOSE_SHEET_IN_EASE,
  COMPOSE_SHEET_MS,
} from 'mastodon/features/ui/util/page_transition';
import { prefersReducedMotion } from 'mastodon/features/ui/util/tab_slide';
import { goBackInApp } from 'mastodon/utils/app_back';

export const COMPOSE_OPEN_CLASS = 'lw-compose-open';

const SNAP_IDLE_MS = 120;
export const INPUT_VISIBLE_PX = 140;
const KEYBOARD_MIN_PX = 120;
const ABOVE_KEYBOARD_SHARE = 0.5;

export const snapTarget = (scrollTop: number, snapY: number): number | null => {
  if (snapY <= 0 || scrollTop <= 0 || scrollTop >= snapY) return null;
  return scrollTop < snapY / 2 ? 0 : snapY;
};

export const inputVisibleScroll = (
  inputTop: number,
  viewport: number,
  snapY: number,
): number =>
  Math.max(0, Math.min(snapY, Math.round(inputTop + INPUT_VISIBLE_PX - viewport)));

const offsetWithin = (scroller: HTMLElement, el: Element | null): number => {
  if (!el) return 0;
  return (
    el.getBoundingClientRect().top -
    scroller.getBoundingClientRect().top +
    scroller.scrollTop
  );
};

const snapPoint = (scroller: HTMLElement): number => {
  if (!scroller.querySelector('.reply-indicator')) return 0;
  return offsetWithin(
    scroller,
    scroller.querySelector(
      '.compose-form__reply-mentions, .compose-form__highlightable',
    ),
  );
};

const inputTop = (scroller: HTMLElement) =>
  offsetWithin(scroller, scroller.querySelector('.compose-form__highlightable'));

const keyboardShown = () => {
  const vv = window.visualViewport;
  return !!vv && window.innerHeight - vv.height > KEYBOARD_MIN_PX;
};

const revealInput = (scroller: HTMLElement, smooth: boolean) => {
  const viewport = keyboardShown()
    ? scroller.clientHeight
    : Math.round(scroller.clientHeight * ABOVE_KEYBOARD_SHARE);
  const target = inputVisibleScroll(inputTop(scroller), viewport, snapPoint(scroller));
  if (scroller.scrollTop >= target) return;
  scroller.scrollTo({ top: target, behavior: smooth ? 'smooth' : 'auto' });
};

const useVisualViewportBox = (page: React.RefObject<HTMLDivElement>, onSettled: () => void) => {
  useEffect(() => {
    const el = page.current;
    const vv = window.visualViewport;
    if (!el || !vv) return undefined;

    const apply = () => {
      el.style.setProperty('--lw-vv-top', `${vv.offsetTop}px`);
      el.style.setProperty('--lw-vv-height', `${vv.height}px`);
    };

    const handleTransitionEnd = (e: TransitionEvent) => {
      if (e.target === el && e.propertyName === 'height') onSettled();
    };

    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    el.addEventListener('transitionend', handleTransitionEnd);

    return () => {
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
      el.removeEventListener('transitionend', handleTransitionEnd);
    };
  }, [page, onSettled]);
};

const useSheetEntrance = (page: React.RefObject<HTMLDivElement>, pushed: boolean) => {
  useLayoutEffect(() => {
    const el = page.current;
    if (!pushed || !el || typeof el.animate !== 'function' || prefersReducedMotion()) return;

    el.animate([{ translate: '0 100%' }, { translate: '0 0' }], {
      duration: COMPOSE_SHEET_MS,
      easing: COMPOSE_SHEET_IN_EASE,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
};

const useTwoStopSnap = (scroller: React.RefObject<HTMLDivElement>) => {
  useEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;

    let touching = false;
    let idle: ReturnType<typeof setTimeout> | null = null;

    const settle = () => {
      idle = null;
      if (touching) return;
      const target = snapTarget(el.scrollTop, snapPoint(el));
      if (target === null) return;
      el.scrollTo({ top: target, behavior: 'smooth' });
    };

    const schedule = () => {
      if (idle !== null) clearTimeout(idle);
      idle = setTimeout(settle, SNAP_IDLE_MS);
    };

    const handleTouchStart = () => {
      touching = true;
    };
    const handleTouchEnd = (e: TouchEvent) => {
      touching = e.touches.length > 0;
      schedule();
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    el.addEventListener('scroll', schedule, { passive: true });

    return () => {
      if (idle !== null) clearTimeout(idle);
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
      el.removeEventListener('scroll', schedule);
    };
  }, [scroller]);
};

export const MobileComposePage: React.FC<{
  children: (submitContainer: HTMLElement | null) => React.ReactNode;
}> = ({ children }) => {
  const history = useAppHistory();
  const pageRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [submitSlot, setSubmitSlot] = useState<HTMLDivElement | null>(null);

  const handleCancel = useCallback(() => {
    goBackInApp(history);
  }, [history]);

  const [pushed] = useState(() => history.action === 'PUSH');

  const keepInputVisible = useCallback(() => {
    if (scrollerRef.current) revealInput(scrollerRef.current, true);
  }, []);

  useEffect(() => {
    document.body.classList.add(COMPOSE_OPEN_CLASS);
    if (scrollerRef.current) revealInput(scrollerRef.current, false);

    return () => {
      document.body.classList.remove(COMPOSE_OPEN_CLASS);
    };
  }, []);

  useSheetEntrance(pageRef, pushed);
  useVisualViewportBox(pageRef, keepInputVisible);
  useTwoStopSnap(scrollerRef);

  return (
    <div className='lw-compose-page' ref={pageRef}>
      <div className='lw-compose-page__bar'>
        <button type='button' className='lw-compose-page__cancel' onClick={handleCancel}>
          <FormattedMessage id='confirmation_modal.cancel' defaultMessage='Cancel' />
        </button>
        <div className='lw-compose-page__submit' ref={setSubmitSlot} />
      </div>

      <div className='lw-compose-page__scroller' ref={scrollerRef}>
        {children(submitSlot)}
      </div>
    </div>
  );
};
