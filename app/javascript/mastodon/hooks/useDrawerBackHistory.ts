import { useEffect, useRef } from 'react';

import { useHistory } from 'react-router';

export const DRAWER_HISTORY_KEY = 'mastodonDrawerKey';

type DrawerState = Record<string, unknown> | null | undefined;

const drawerKeyOf = (state: unknown) =>
  (state as DrawerState)?.[DRAWER_HISTORY_KEY] as number | undefined;

export const useDrawerBackHistory = (open: boolean, onClose: () => void) => {
  const history = useHistory();
  const keyRef = useRef<number | null>(null);
  const markedPathRef = useRef<string | null>(null);
  const onCloseRef = useRef(onClose);

  onCloseRef.current = onClose;

  useEffect(
    () =>
      history.listen((location, action) => {
        const key = drawerKeyOf(location.state);

        if (action === 'REPLACE') {
          if (
            keyRef.current !== null &&
            key === undefined &&
            location.pathname + location.search === markedPathRef.current
          ) {
            const { pathname, search, hash } = location;

            history.replace(
              { pathname, search, hash },
              {
                ...(location.state as Record<string, unknown> | null),
                [DRAWER_HISTORY_KEY]: keyRef.current,
              },
            );
          }
          return;
        }

        if (action !== 'POP') return;

        if (keyRef.current !== null) {
          if (key !== keyRef.current) {
            keyRef.current = null;
            onCloseRef.current();
          }
          return;
        }

        if (key !== undefined) history.goBack();
      }),
    [history],
  );

  useEffect(() => {
    if (open && keyRef.current === null) {
      const key = Date.now();
      const { pathname, search, hash, state } = history.location;

      keyRef.current = key;
      markedPathRef.current = pathname + search;
      history.push(
        { pathname, search, hash },
        {
          ...(state as Record<string, unknown> | null),
          [DRAWER_HISTORY_KEY]: key,
        },
      );
      return;
    }

    if (!open && keyRef.current !== null) {
      const key = keyRef.current;

      keyRef.current = null;
      if (drawerKeyOf(history.location.state) === key) history.goBack();
    }
  }, [open, history]);
};
