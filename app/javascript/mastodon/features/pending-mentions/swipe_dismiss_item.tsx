import { useCallback, useEffect, useRef, useState } from 'react';

import classNames from 'classnames';

import MessageCircleXIcon from '@/styles/bird-theme-svg/message-circle-x.svg?react';
import { reduceMotion } from 'mastodon/initial_state';

import {
  classifyGesture,
  clampOffset,
  isArmed,
  isEdgeStart,
  shouldDismiss,
} from './swipe_gesture';
import type { GestureAxis } from './swipe_gesture';

const LEAVE_MS = 180;

interface Gesture {
  pointerId: number;
  startX: number;
  startY: number;
  width: number;
  axis: GestureAxis;
  offset: number;
  lastX: number;
  lastT: number;
  velocity: number;
}

const prefersReducedMotion = () => {
  if (reduceMotion) return true;

  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

type Phase = 'idle' | 'dragging' | 'settling' | 'leaving';

export const SwipeDismissItem: React.FC<{
  label: string;
  disabled?: boolean;
  onDismiss: () => unknown;
  children: React.ReactNode;
}> = ({ label, disabled, onDismiss, children }) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const suppressClickRef = useRef(false);
  const mountedRef = useRef(true);
  const [phase, setPhase] = useState<Phase>('idle');
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  const paint = useCallback((offset: number) => {
    const node = contentRef.current;
    if (node) node.style.transform = offset ? `translateX(${offset}px)` : '';
  }, []);

  const settle = useCallback(() => {
    setArmed(false);
    paint(0);

    if (prefersReducedMotion()) {
      setPhase('idle');
      return;
    }

    setPhase('settling');
    window.setTimeout(() => {
      if (!mountedRef.current) return;
      setPhase((current) => (current === 'settling' ? 'idle' : current));
    }, LEAVE_MS + 50);
  }, [paint]);

  const dismiss = useCallback(
    (width: number) => {
      setPhase('leaving');
      paint(-width);

      const run = async () => {
        try {
          await onDismiss();
        } finally {
          if (mountedRef.current) settle();
        }
      };

      window.setTimeout(
        () => {
          void run();
        },
        prefersReducedMotion() ? 0 : LEAVE_MS,
      );
    },
    [onDismiss, paint, settle],
  );

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (disabled || event.pointerType !== 'touch' || !event.isPrimary) return;
      if (phase === 'leaving') return;
      if (isEdgeStart(event.clientX, window.innerWidth)) return;

      gestureRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        width: event.currentTarget.getBoundingClientRect().width,
        axis: 'pending',
        offset: 0,
        lastX: event.clientX,
        lastT: event.timeStamp,
        velocity: 0,
      };
      suppressClickRef.current = false;
    },
    [disabled, phase],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;

      const dx = event.clientX - gesture.startX;

      if (gesture.axis === 'pending') {
        gesture.axis = classifyGesture(dx, event.clientY - gesture.startY);
        if (gesture.axis === 'vertical') {
          gestureRef.current = null;
          return;
        }
        if (gesture.axis === 'pending') return;

        event.currentTarget.setPointerCapture(event.pointerId);
        suppressClickRef.current = true;
        setPhase('dragging');
      }

      const dt = event.timeStamp - gesture.lastT;
      if (dt > 0) gesture.velocity = (event.clientX - gesture.lastX) / dt;
      gesture.lastX = event.clientX;
      gesture.lastT = event.timeStamp;

      gesture.offset = clampOffset(dx, gesture.width);
      paint(gesture.offset);
      setArmed(isArmed(gesture.offset, gesture.width));
    },
    [paint],
  );

  const finish = useCallback(
    (event: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
      const gesture = gestureRef.current;
      if (!gesture || gesture.pointerId !== event.pointerId) return;

      gestureRef.current = null;
      if (gesture.axis !== 'horizontal') return;

      if (
        !cancelled &&
        shouldDismiss(gesture.offset, gesture.width, gesture.velocity)
      ) {
        dismiss(gesture.width);
      } else {
        settle();
      }
    },
    [dismiss, settle],
  );

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      finish(event, false);
    },
    [finish],
  );

  const handlePointerCancel = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      finish(event, true);
    },
    [finish],
  );

  const handleClickCapture = useCallback((event: React.MouseEvent) => {
    if (!suppressClickRef.current) return;

    suppressClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  }, []);

  const handleTransitionEnd = useCallback((event: React.TransitionEvent) => {
    if (event.target !== event.currentTarget) return;

    setPhase((current) => (current === 'settling' ? 'idle' : current));
  }, []);

  return (
    <div
      className={classNames('pending-swipe', {
        'pending-swipe--active': phase !== 'idle',
        'pending-swipe--armed': armed || phase === 'leaving',
      })}
    >
      <div className='pending-swipe__action' aria-hidden='true'>
        <MessageCircleXIcon className='icon icon-message-circle-x' />
        <span>{label}</span>
      </div>

      <div
        ref={contentRef}
        className={classNames('pending-swipe__content', {
          'pending-swipe__content--animating':
            phase === 'settling' || phase === 'leaving',
        })}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onClickCapture={handleClickCapture}
        onTransitionEnd={handleTransitionEnd}
      >
        {children}
      </div>
    </div>
  );
};
