import { useState } from 'react';

import { Router } from 'react-router';

import { act, render } from '@testing-library/react';
import { createMemoryHistory } from 'history';
import type { MemoryHistory } from 'history';

import {
  DRAWER_HISTORY_KEY,
  useDrawerBackHistory,
} from '../useDrawerBackHistory';

let setOpen: (open: boolean) => void = () => undefined;

const Drawer: React.FC = () => {
  const [open, setOpenState] = useState(false);

  setOpen = setOpenState;
  useDrawerBackHistory(open, () => {
    setOpenState(false);
  });

  return <div data-testid='drawer'>{open ? 'open' : 'closed'}</div>;
};

const setup = () => {
  const history = createMemoryHistory({
    initialEntries: ['/start', '/home'],
    initialIndex: 1,
  });
  const view = render(
    <Router history={history}>
      <Drawer />
    </Router>,
  );

  return { history, state: () => view.getByTestId('drawer').textContent };
};

const goBack = (history: MemoryHistory) => {
  act(() => {
    history.goBack();
  });
};

describe('useDrawerBackHistory', () => {
  it('closes the drawer on back without leaving the page', () => {
    const { history, state } = setup();

    act(() => {
      setOpen(true);
    });
    expect(history.length).toBe(3);
    expect(history.location.pathname).toBe('/home');

    goBack(history);

    expect(state()).toBe('closed');
    expect(history.location.pathname).toBe('/home');
    expect(history.index).toBe(1);
  });

  it('removes its entry when the drawer is closed another way', () => {
    const { history } = setup();

    act(() => {
      setOpen(true);
    });
    act(() => {
      setOpen(false);
    });

    expect(history.index).toBe(1);
    expect(history.location.state).toBeUndefined();
  });

  it('skips the leftover entry after following a drawer link', () => {
    const { history } = setup();

    act(() => {
      setOpen(true);
    });
    act(() => {
      history.push('/bookmarks');
      setOpen(false);
    });

    goBack(history);

    expect(history.location.pathname).toBe('/home');
    expect(
      (history.location.state as Record<string, unknown> | undefined)?.[
        DRAWER_HISTORY_KEY
      ],
    ).toBeUndefined();
  });

  it('leaves no duplicate entry when a drawer link points at the current screen', () => {
    const { history } = setup();

    act(() => {
      setOpen(true);
    });
    act(() => {
      history.replace('/home');
      setOpen(false);
    });

    expect(history.index).toBe(1);
    expect(history.location.pathname).toBe('/home');
    expect(
      (history.location.state as Record<string, unknown> | undefined)?.[
        DRAWER_HISTORY_KEY
      ],
    ).toBeUndefined();
  });
});
