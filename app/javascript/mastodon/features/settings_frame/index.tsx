import { useCallback, useEffect, useRef, useState } from 'react';

import { defineMessages, useIntl } from 'react-intl';

import classNames from 'classnames';
import { useHistory, useLocation } from 'react-router-dom';

import { DIRTY_ATTRIBUTE } from 'mastodon/admin/unsaved_changes';
import { useMessagesLayout } from 'mastodon/features/messages/components/shell';
import { layoutFromWindow } from 'mastodon/is_mobile';

import {
  SETTINGS_FRAME_PREFIX,
  classifyLink,
  innerPathFor,
  outerPathFor,
} from './paths';
import { appearanceClassesOf, syncThemeVars } from './theme_vars';
import type { ThemeVars } from './theme_vars';

export { SETTINGS_FRAME_PREFIX, innerPathFor, outerPathFor } from './paths';

const messages = defineMessages({
  title: { id: 'settings_frame.title', defaultMessage: 'Settings' },
  unsavedConfirm: {
    id: 'settings_frame.unsaved_confirm',
    defaultMessage: 'You have unsaved changes. Leave this page anyway?',
  },
});

const inSettings = (pathname: string) =>
  pathname === SETTINGS_FRAME_PREFIX ||
  pathname.startsWith(`${SETTINGS_FRAME_PREFIX}/`);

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

const hasUnsavedChanges = (frame: HTMLIFrameElement | null): boolean =>
  readFrame(frame)?.doc.body.hasAttribute(DIRTY_ATTRIBUTE) ?? false;

const useDoubleFrame = (
  innerPath: string,
  enabled: boolean,
  confirmMessage: string,
) => {
  const history = useHistory();
  const frames = useRef<(HTMLIFrameElement | null)[]>([null, null]);
  const [visible, setVisible] = useState<Slot>(0);
  const visibleRef = useRef<Slot>(0);
  const shownRef = useRef(innerPath);
  const pendingRef = useRef<{ path: string; push: boolean } | null>(null);
  const loadedOnceRef = useRef(false);
  const submittedRef = useRef(false);
  const quietRef = useRef(false);
  const refocusRef = useRef(false);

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

      const outer = outerPathFor(path);
      const here = `${history.location.pathname}${history.location.search}`;
      quietRef.current = true;
      try {
        if (push && outer !== here) history.push(outer);
        else history.replace(outer);
      } finally {
        quietRef.current = false;
      }
    },
    [history],
  );

  const intercept = useCallback(
    (win: Window) => {
      win.document.addEventListener('click', (event) => {
        const link = classifyLink(event, win.location);
        if (!link) return;

        event.preventDefault();
        if (link.kind === 'same') return;

        if (link.kind === 'top') {
          quietRef.current = true;
          window.location.assign(link.path);
          return;
        }

        load(link.path, true);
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
        if (loadedOnceRef.current) submittedRef.current = true;
        loadedOnceRef.current = true;
        pendingRef.current = null;
        report(win, doc, false);
        return;
      }

      const pending = pendingRef.current;
      if (!pending) return;
      pendingRef.current = null;

      void doc.fonts.ready.then(() => {
        const previous = frames.current[other(slot)];
        refocusRef.current =
          Boolean(previous) && document.activeElement === previous;
        visibleRef.current = slot;
        setVisible(slot);
        report(win, doc, pending.push);
      });
    },
    [intercept, report],
  );

  useEffect(() => {
    if (!refocusRef.current) return;
    refocusRef.current = false;
    readFrame(frames.current[visible] ?? null)?.win.focus();
  }, [visible]);

  useEffect(() => {
    if (!enabled) return;

    const isDirty = () =>
      hasUnsavedChanges(frames.current[visibleRef.current] ?? null);

    const unblock = history.block(() =>
      quietRef.current || !isDirty() ? undefined : confirmMessage,
    );
    const unlisten = history.listen((location) => {
      if (inSettings(location.pathname) || !submittedRef.current) return;

      quietRef.current = true;
      window.location.assign(
        `${location.pathname}${location.search}${location.hash}`,
      );
    });
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!quietRef.current && isDirty()) event.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      unblock();
      unlisten();
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [enabled, history, confirmMessage]);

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
  const intl = useIntl();
  const { pathname, search } = useLocation();
  const mobile = layoutFromWindow() === 'mobile' || Boolean(multiColumn);
  const innerPath = innerPathFor(pathname, search);
  const { frames, visible, handleLoad, firstPath } = useDoubleFrame(
    innerPath,
    !mobile,
    intl.formatMessage(messages.unsavedConfirm),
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
          title={intl.formatMessage(messages.title)}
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
