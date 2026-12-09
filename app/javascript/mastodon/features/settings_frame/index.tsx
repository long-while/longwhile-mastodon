import { useCallback, useEffect, useRef, useState } from 'react';

import classNames from 'classnames';
import { useHistory, useLocation } from 'react-router-dom';

import { useMessagesLayout } from 'mastodon/features/messages/components/shell';
import { layoutFromWindow } from 'mastodon/is_mobile';

import { innerPathFor, interceptedPath, outerPathFor } from './paths';
import { appearanceClassesOf, syncThemeVars } from './theme_vars';
import type { ThemeVars } from './theme_vars';

export { SETTINGS_FRAME_PREFIX, innerPathFor, outerPathFor } from './paths';

const leftSettings = (doc: Document): boolean =>
  !doc.body.classList.contains('admin');

const readFrame = (frame: HTMLIFrameElement | null) => {
  try {
    const win = frame?.contentWindow;
    if (!win || win.location.href === 'about:blank') return null;

    return { win, doc: win.document };
  } catch {
    return null;
  }
};

const pathOf = (win: Window) =>
  `${win.location.pathname}${win.location.search}`;

type Slot = 0 | 1;
const other = (slot: Slot): Slot => (slot === 0 ? 1 : 0);

const useDoubleFrame = (innerPath: string, enabled: boolean) => {
  const history = useHistory();
  const frames = useRef<(HTMLIFrameElement | null)[]>([null, null]);
  const [visible, setVisible] = useState<Slot>(0);
  const visibleRef = useRef<Slot>(0);
  const shownRef = useRef(innerPath);
  const pendingRef = useRef<{ path: string; push: boolean } | null>(null);

  const load = useCallback((path: string, push: boolean) => {
    const standby = frames.current[other(visibleRef.current)];
    if (!standby?.contentWindow) return;

    pendingRef.current = { path, push };
    shownRef.current = path;
    standby.contentWindow.location.replace(path);
  }, []);

  const report = useCallback(
    (win: Window, doc: Document, push: boolean) => {
      const path = pathOf(win);
      shownRef.current = path;
      if (doc.title) document.title = doc.title;
      if (push) history.push(outerPathFor(path));
      else history.replace(outerPathFor(path));
    },
    [history],
  );

  const intercept = useCallback(
    (win: Window) => {
      win.document.addEventListener('click', (event) => {
        const path = interceptedPath(event, win.location);
        if (!path) return;

        event.preventDefault();
        load(path, true);
      });
    },
    [load],
  );

  const handleLoad = useCallback(
    (slot: Slot) => {
      const frame = readFrame(frames.current[slot] ?? null);
      if (!frame) return;

      const { win, doc } = frame;
      if (leftSettings(doc)) {
        window.location.assign(win.location.href);
        return;
      }

      if (
        appearanceClassesOf(doc.body) !== appearanceClassesOf(document.body)
      ) {
        window.location.replace(outerPathFor(pathOf(win)));
        return;
      }

      intercept(win);

      if (slot === visibleRef.current) {
        pendingRef.current = null;
        report(win, doc, false);
        return;
      }

      const pending = pendingRef.current;
      if (!pending) return;
      pendingRef.current = null;

      void doc.fonts.ready.then(() => {
        visibleRef.current = slot;
        setVisible(slot);
        report(win, doc, pending.push);
      });
    },
    [intercept, report],
  );

  useEffect(() => {
    if (!enabled) return;

    let applied: ThemeVars = {};
    let target: HTMLElement | null = null;
    const tick = () => {
      const frame = readFrame(frames.current[visible] ?? null);
      const body = frame?.doc.body ?? null;
      if (!body) return;
      if (body !== target) {
        target = body;
        applied = {};
      }
      applied = syncThemeVars(document.body, body, applied);
    };

    tick();
    const timer = window.setInterval(tick, 500);
    return () => {
      window.clearInterval(timer);
    };
  }, [enabled, visible]);

  useEffect(() => {
    if (!enabled || shownRef.current === innerPath) return;
    load(innerPath, false);
  }, [enabled, innerPath, load]);

  return { frames, visible, handleLoad, firstPath: useRef(innerPath).current };
};

const SettingsFrame: React.FC<{ multiColumn?: boolean }> = ({
  multiColumn,
}) => {
  const { pathname, search } = useLocation();
  const mobile = layoutFromWindow() === 'mobile' || Boolean(multiColumn);
  const innerPath = innerPathFor(pathname, search);
  const { frames, visible, handleLoad, firstPath } = useDoubleFrame(
    innerPath,
    !mobile,
  );

  useMessagesLayout(!mobile);

  useEffect(() => {
    if (mobile) window.location.replace(innerPath);
  }, [mobile, innerPath]);

  const setFrame0 = useCallback(
    (el: HTMLIFrameElement | null) => {
      frames.current[0] = el;
    },
    [frames],
  );
  const setFrame1 = useCallback(
    (el: HTMLIFrameElement | null) => {
      frames.current[1] = el;
    },
    [frames],
  );

  const handleLoad0 = useCallback(() => {
    handleLoad(0);
  }, [handleLoad]);
  const handleLoad1 = useCallback(() => {
    handleLoad(1);
  }, [handleLoad]);

  if (mobile) return null;

  return (
    <div className='settings-frame'>
      {([0, 1] as const).map((slot) => (
        <iframe
          key={slot}
          ref={slot === 0 ? setFrame0 : setFrame1}
          className={classNames('settings-frame__iframe', {
            'settings-frame__iframe--hidden': slot !== visible,
          })}
          src={slot === 0 ? firstPath : 'about:blank'}
          title='settings'
          aria-hidden={slot !== visible}
          tabIndex={slot === visible ? undefined : -1}
          onLoad={slot === 0 ? handleLoad0 : handleLoad1}
        />
      ))}
    </div>
  );
};

// eslint-disable-next-line import/no-default-export
export default SettingsFrame;
