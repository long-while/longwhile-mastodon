import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import classNames from 'classnames';

import { Icon } from 'mastodon/components/icon';
import type { IconProp } from 'mastodon/components/icon';
import { animateTabChange } from 'mastodon/features/ui/util/tab_slide';
import { useMobileLayout } from 'mastodon/hooks/useMobileLayout';
import { isStandaloneDisplay } from 'mastodon/utils/display_mode';
import {
  HAPTIC_SWITCH_ID,
  canVibrate,
  ensureHapticSwitch,
  tickHaptic,
} from 'mastodon/utils/haptics';
import {
  currentSwipeScreen,
  mixRect,
  registerSwipeScreen,
} from 'mastodon/utils/swipe_navigation';
import type { SwipeTabPaint } from 'mastodon/utils/swipe_navigation';
import type { TabPeekSource } from 'mastodon/utils/tab_panes';

export interface SwipeTab {
  key: string;
  label: React.ReactNode;
  icon?: IconProp;
}

interface Props {
  tabs: readonly SwipeTab[];
  active: number;
  onSelect: (index: number) => void;
  onActiveClick?: () => void;
  as?: 'div' | 'span';
  className?: string;
  label?: string;
  swipeable?: boolean;
  drawerOnFirst?: boolean;
  peekFor?: (index: number) => TabPeekSource | null;
  rememberKey?: string;
}

const ICON_SIZE = 17;
const ICON_GAP = 8;
const INDICATOR_EXTRA = 22;

interface Rect {
  left: number;
  width: number;
}

const useSwipeEnabled = (swipeable: boolean) => {
  const [standalone] = useState(isStandaloneDisplay);
  const mobile = useMobileLayout();

  return { standalone, swipe: swipeable && standalone && mobile };
};

const lastActiveTab = new Map<string, number>();

const useIndicator = (
  tabs: readonly SwipeTab[],
  active: number,
  rememberKey?: string,
) => {
  const rootRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const tabAt = useCallback(
    (index: number) =>
      rootRef.current?.querySelectorAll<HTMLButtonElement>('.lw-tabs__tab')[
        index
      ] ?? null,
    [],
  );

  const measure = useCallback(
    (index: number): Rect | null => {
      const tab = tabAt(index);
      const label = tab?.querySelector<HTMLElement>('.lw-tabs__label');
      if (!tab || !label) return null;

      const icon = tabs[index]?.icon ? ICON_SIZE + ICON_GAP : 0;
      const width = label.offsetWidth + icon + INDICATOR_EXTRA;

      return { left: tab.offsetLeft + tab.offsetWidth / 2 - width / 2, width };
    },
    [tabs, tabAt],
  );

  const paint = useCallback(
    (state: SwipeTabPaint | null, dragging: boolean) => {
      const root = rootRef.current;
      const indicator = indicatorRef.current;
      if (!root) return;

      root.classList.toggle('lw-tabs--dragging', dragging);
      root.querySelectorAll<HTMLElement>('.lw-tabs__tab').forEach((tab, index) => {
        let amount = index === active ? 1 : 0;
        if (state) {
          if (index === state.from) amount = 1 - state.progress;
          else if (index === state.to) amount = state.progress;
          else amount = 0;
        }
        tab.style.setProperty('--lw-tab-a', amount.toFixed(3));
      });

      const from = measure(state ? state.from : active);
      const to = state ? measure(state.to) : from;
      if (!indicator || !from || !to) return;

      const rect = mixRect(from, to, state ? state.progress : 0);
      indicator.style.transform = `translate3d(${rect.left}px, 0, 0)`;
      indicator.style.width = `${rect.width}px`;

      if (rememberKey && state?.progress === 1) lastActiveTab.set(rememberKey, state.to);
    },
    [active, measure, rememberKey],
  );

  const firstPaint = useRef(true);
  useLayoutEffect(() => {
    const first = firstPaint.current;
    firstPaint.current = false;
    const previous = rememberKey ? lastActiveTab.get(rememberKey) : undefined;
    if (rememberKey) lastActiveTab.set(rememberKey, active);

    const slideFrom = first && previous !== undefined && previous !== active;
    paint(slideFrom ? { from: previous, to: active, progress: 0 } : null, first);
    if (!first) return;

    requestAnimationFrame(() => {
      rootRef.current?.classList.remove('lw-tabs--dragging');
      if (slideFrom) paint(null, false);
    });
  }, [paint, rememberKey, active]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof ResizeObserver === 'undefined') return undefined;

    const observer = new ResizeObserver(() => {
      paint(null, false);
    });
    observer.observe(root);

    return () => {
      observer.disconnect();
    };
  }, [paint]);

  return { rootRef, indicatorRef, paint };
};

const HapticLabel: React.FC = () => {
  useEffect(() => {
    ensureHapticSwitch();
  }, []);

  return (
    // eslint-disable-next-line jsx-a11y/label-has-associated-control
    <label
      htmlFor={HAPTIC_SWITCH_ID}
      className='lw-tabs__haptic'
      aria-hidden
    />
  );
};

export const SwipeTabs: React.FC<Props> = ({
  tabs,
  active,
  onSelect,
  onActiveClick,
  as: Root = 'div',
  className,
  label,
  swipeable = false,
  drawerOnFirst = true,
  peekFor,
  rememberKey,
}) => {
  const { standalone, swipe } = useSwipeEnabled(swipeable);
  const { rootRef, indicatorRef, paint } = useIndicator(
    tabs,
    active,
    rememberKey,
  );
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!swipe) return undefined;

    return registerSwipeScreen({
      count: tabs.length,
      active,
      drawerOnFirst,
      select: (index) => {
        if (mountedRef.current) selectRef.current(index);
      },
      paint,
      peek: peekFor,
    });
  }, [swipe, tabs.length, active, paint, drawerOnFirst, peekFor]);

  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      const index = Number(event.currentTarget.dataset.index);

      if (standalone && canVibrate()) tickHaptic();
      if (index === active) {
        onActiveClick?.();
        return;
      }

      const screen = currentSwipeScreen();
      const handled =
        swipe &&
        screen?.paint === paint &&
        animateTabChange(screen, index, () => {
          onSelect(index);
        });

      if (!handled) onSelect(index);
    },
    [active, onActiveClick, onSelect, standalone, swipe, paint],
  );

  const withHapticLabel = standalone && !canVibrate();

  return (
    <Root
      ref={rootRef as React.RefObject<HTMLDivElement>}
      role='tablist'
      aria-label={label}
      className={classNames('lw-tabs', className)}
    >
      {tabs.map((tab, index) => (
        <button
          key={tab.key}
          type='button'
          role='tab'
          aria-selected={index === active}
          data-index={index}
          className={classNames('lw-tabs__tab', { active: index === active })}
          style={{ '--lw-tab-a': index === active ? 1 : 0 } as React.CSSProperties}
          onClick={handleClick}
        >
          <span className='lw-tabs__content'>
            {tab.icon && (
              <span className='lw-tabs__icon' aria-hidden>
                <Icon id={`lw-tab-${tab.key}`} icon={tab.icon} />
              </span>
            )}
            <span className='lw-tabs__label'>{tab.label}</span>
          </span>
          {withHapticLabel && <HapticLabel />}
        </button>
      ))}
      <span className='lw-tabs__indicator' ref={indicatorRef} aria-hidden />
    </Root>
  );
};
