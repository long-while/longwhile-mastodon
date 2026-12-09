import { useCallback, useEffect, useMemo, useRef } from 'react';

import classNames from 'classnames';
import { useLocation } from 'react-router-dom';

import { useIdentity } from 'mastodon/identity_context';
import { registerTabPane } from 'mastodon/utils/tab_panes';

import BundleContainer from '../containers/bundle_container';
import { Firehose, HomeTimeline } from '../util/async-components';
import { TabPaneContext } from '../util/tab_pane_context';

import { preloadBundle } from './bundle';
import BundleColumnError from './bundle_column_error';
import { ColumnLoading } from './column_loading';
import { timelinePaneId } from './timeline_tabs';

type TimelineKey = 'home' | 'public';

const TIMELINE_KEYS: readonly TimelineKey[] = ['home', 'public'];

const activeKeyFor = (pathname: string): TimelineKey =>
  pathname === '/public' ? 'public' : 'home';

interface PaneProps {
  timeline: TimelineKey;
  hidden: boolean;
}

const renderError = (props: object) => (
  <BundleColumnError {...props} errorType='network' />
);

const TimelinePane: React.FC<PaneProps> = ({ timeline, hidden }) => {
  const elementRef = useRef<HTMLDivElement>(null);
  const scrollKeyRef = useRef<string | null>(null);
  const hiddenRef = useRef(hidden);
  const state = useMemo(() => ({ hidden, scrollKeyRef }), [hidden]);

  hiddenRef.current = hidden;

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return undefined;

    return registerTabPane(timelinePaneId(timeline), {
      element,
      isHidden: () => hiddenRef.current,
      scrollKey: () => scrollKeyRef.current,
    });
  }, [timeline]);

  const renderLoading = useCallback(
    () => (hidden ? null : <ColumnLoading />),
    [hidden],
  );

  const fetchComponent = timeline === 'home' ? HomeTimeline : Firehose;
  const params = timeline === 'public' ? { feedType: 'public' } : {};

  return (
    <TabPaneContext.Provider value={state}>
      <div
        ref={elementRef}
        className={classNames('lw-tab-pane', { 'lw-tab-pane--hidden': hidden })}
        data-timeline={timeline}
      >
        <BundleContainer
          fetchComponent={fetchComponent}
          loading={renderLoading}
          error={renderError}
        >
          {(Component: React.ComponentType<Record<string, unknown>>) => (
            <Component multiColumn={false} {...params} />
          )}
        </BundleContainer>
      </div>
    </TabPaneContext.Provider>
  );
};

export const TimelineKeepAlive: React.FC = () => {
  const { pathname } = useLocation();
  const { signedIn } = useIdentity();
  const active = activeKeyFor(pathname);
  const visitedRef = useRef(new Set<TimelineKey>());

  visitedRef.current.add(active);

  useEffect(() => {
    if (!signedIn) return;

    void preloadBundle(HomeTimeline);
    void preloadBundle(Firehose);
  }, [signedIn]);

  const keys = TIMELINE_KEYS.filter(
    (key) => key === active || (signedIn && visitedRef.current.has(key)),
  );

  return (
    <>
      {keys.map((key) => (
        <TimelinePane key={key} timeline={key} hidden={key !== active} />
      ))}
    </>
  );
};
