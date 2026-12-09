import { act, renderHook } from '@testing-library/react';

import type { ApiDmRoomJSON } from 'mastodon/api_types/dm_rooms';
import { fireEvent, render, screen } from 'mastodon/test_helpers';

import { RoomCategoryTabs } from '../components/room_category_tabs';
import { RoomListItem } from '../components/room_list_item';
import { RoomSelectActions } from '../components/room_select_actions';
import { BATCH_LIMIT, useRoomSelection } from '../util/use_room_selection';

const apiSetDmRoomsCategory = vi.fn();

vi.mock('mastodon/api/dm_rooms', () => ({
  apiSetDmRoomsCategory: (roomIds: string[], categoryId: string | null) =>
    apiSetDmRoomsCategory(roomIds, categoryId) as unknown,
}));

const dispatched: unknown[] = [];
let lastModal: { modalType: string; modalProps: Record<string, unknown> };

const dispatch = vi.fn((action: unknown): unknown => {
  if (typeof action === 'function') {
    return (action as (d: typeof dispatch, g: () => unknown) => unknown)(
      dispatch,
      () => ({}),
    );
  }
  dispatched.push(action);
  return action;
});

vi.mock('mastodon/store', () => ({
  useAppDispatch: () => dispatch,
  useAppSelector: () => undefined,
}));

vi.mock('mastodon/actions/modal', () => ({
  openModal: (payload: typeof lastModal) => {
    lastModal = payload;
    return { type: 'MODAL_OPEN', payload };
  },
}));

vi.mock('../components/room_avatar', () => ({
  RoomAvatar: () => <span data-testid='avatar' />,
}));

const categories = [
  { id: '10', name: 'Friends' },
  { id: '20', name: 'Work' },
];

const room = (id: string, name: string): ApiDmRoomJSON =>
  ({
    id,
    title: name,
    accounts: [],
    last_status: null,
    unread_count: 0,
    root_status_id: null,
    last_read_status_id: null,
    category_id: null,
  }) as unknown as ApiDmRoomJSON;

beforeEach(() => {
  apiSetDmRoomsCategory.mockReset();
  apiSetDmRoomsCategory.mockImplementation(
    (roomIds: string[], categoryId: string | null) =>
      Promise.resolve({ room_ids: roomIds, category_id: categoryId }),
  );
  dispatch.mockClear();
  dispatched.length = 0;
});

describe('<RoomCategoryTabs />', () => {
  const renderTabs = (
    list: typeof categories,
    props: Partial<{ selecting: boolean; canEdit: boolean }> = {},
  ) => {
    const handlers = {
      onManage: vi.fn(),
      onSelect: vi.fn(),
      onChangeSelecting: vi.fn(),
    };
    render(
      <RoomCategoryTabs
        categories={list}
        activeId={null}
        selecting={props.selecting ?? false}
        canEdit={props.canEdit ?? true}
        {...handlers}
      />,
    );
    return handlers;
  };

  const buttonNames = () => {
    const list = document.querySelector('.dm-room-categories__list');

    return Array.from(list?.querySelectorAll('button') ?? []).map(
      (button) => button.textContent,
    );
  };

  it.each([
    ['no folders', []],
    ['folders', categories],
  ])('always offers a dashed "Add folder +" chip with %s', (_name, list) => {
    const { onManage } = renderTabs(list);

    const add = screen.getByRole('button', { name: 'Add folder +' });
    expect(add.classList.contains('dm-room-categories__chip--add')).toBe(true);
    expect(document.querySelector('.dm-room-categories__manage')).toBeNull();

    fireEvent.click(add);
    expect(onManage).toHaveBeenCalledTimes(1);
  });

  it('puts "Edit" at the far right, outside the scrolling chip list', () => {
    const { onChangeSelecting } = renderTabs(categories);

    const edit = screen.getByRole('button', { name: 'Edit' });
    expect(edit.closest('.dm-room-categories__list')).toBeNull();
    expect(edit.parentElement?.lastElementChild).toBe(edit);
    expect(buttonNames()).toEqual(['All', 'Friends', 'Work', 'Add folder +']);

    fireEvent.click(edit);
    expect(onChangeSelecting).toHaveBeenCalledWith(true);
  });

  it('hides "Edit" when there are no rooms', () => {
    renderTabs(categories, { canEdit: false });

    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('shows "Edit folders", the folders and "Done" while editing', () => {
    const { onManage, onSelect, onChangeSelecting } = renderTabs(categories, {
      selecting: true,
      canEdit: false,
    });

    expect(screen.queryByRole('button', { name: 'Add folder +' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(buttonNames()).toEqual(['Edit folders', 'All', 'Friends', 'Work']);

    fireEvent.click(screen.getByRole('button', { name: 'Work' }));
    expect(onSelect).toHaveBeenCalledWith('20');

    fireEvent.click(screen.getByRole('button', { name: 'Edit folders' }));
    expect(onManage).toHaveBeenCalledTimes(1);

    const done = screen.getByRole('button', { name: 'Done' });
    expect(done.closest('.dm-room-categories__list')).toBeNull();
    fireEvent.click(done);
    expect(onChangeSelecting).toHaveBeenCalledWith(false);
  });
});

describe('<RoomListItem /> in edit mode', () => {
  it('is a link normally', () => {
    render(<RoomListItem room={room('1', 'Alice')} myAccountId='9' />);

    expect(screen.getByRole('link').getAttribute('href')).toBe('/messages/1');
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('toggles its checkbox from anywhere on the row and does not navigate', () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <RoomListItem
        room={room('1', 'Alice')}
        myAccountId='9'
        selection={{ checked: false, onToggle }}
      />,
    );

    expect(screen.queryByRole('link')).toBeNull();

    fireEvent.click(screen.getByText('Alice'));
    expect(onToggle).toHaveBeenCalledWith('1');

    rerender(
      <RoomListItem
        room={room('1', 'Alice')}
        myAccountId='9'
        selection={{ checked: true, onToggle }}
      />,
    );
    expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(true);
  });
});

describe('<RoomSelectActions />', () => {
  const renderActions = (
    props: Partial<{ selected: number; canRemove: boolean; busy: boolean }>,
  ) => {
    const handlers = {
      onSelectAll: vi.fn(),
      onClearSelection: vi.fn(),
      onMove: vi.fn(),
      onRemove: vi.fn(),
    };
    render(
      <RoomSelectActions
        selectedCount={props.selected ?? 0}
        visibleCount={3}
        canRemove={props.canRemove ?? false}
        busy={props.busy ?? false}
        {...handlers}
      />,
    );
    return handlers;
  };

  const button = (name: RegExp) =>
    screen.getByRole<HTMLButtonElement>('button', { name });

  it('disables moving and removing while nothing is selected', () => {
    const handlers = renderActions({});

    expect(button(/Move to folder/).disabled).toBe(true);
    expect(button(/Remove from folder/).disabled).toBe(true);
    fireEvent.click(button(/Select all/));
    expect(handlers.onSelectAll).toHaveBeenCalled();
  });

  it('shows the count and enables the actions once something is selected', () => {
    const handlers = renderActions({ selected: 2, canRemove: true });

    expect(button(/Deselect all/).textContent).toContain('(2)');
    fireEvent.click(button(/Move to folder/));
    fireEvent.click(button(/Remove from folder/));
    expect(handlers.onMove).toHaveBeenCalled();
    expect(handlers.onRemove).toHaveBeenCalled();
  });

  it('cannot remove when none of the selected rooms is in a folder', () => {
    renderActions({ selected: 2, canRemove: false });

    expect(button(/Remove from folder/).disabled).toBe(true);
  });

  it('disables everything while busy', () => {
    renderActions({ selected: 2, canRemove: true, busy: true });

    expect(button(/Deselect all/).disabled).toBe(true);
    expect(button(/Move to folder/).disabled).toBe(true);
  });
});

describe('useRoomSelection', () => {
  const setup = (
    visibleRoomIds: string[],
    activeCategory: string | null = null,
  ) =>
    renderHook(
      ({ ids, active }: { ids: string[]; active: string | null }) =>
        useRoomSelection({
          visibleRoomIds: ids,
          categories,
          activeCategory: active,
        }),
      { initialProps: { ids: visibleRoomIds, active: activeCategory } },
    );

  const flush = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 0)));

  it('toggles, selects all and counts only visible rooms', () => {
    const { result, rerender } = setup(['1', '2', '3']);

    act(() => {
      result.current.changeSelecting(true);
      result.current.toggle('2');
    });
    expect(result.current.selected).toEqual(['2']);

    act(() => {
      result.current.toggle('2');
    });
    expect(result.current.selected).toEqual([]);

    act(() => {
      result.current.selectAll();
    });
    expect(result.current.selected).toEqual(['1', '2', '3']);

    rerender({ ids: ['1', '3'], active: null });
    expect(result.current.selected).toEqual(['1', '3']);
  });

  it('moves the selected rooms in one request and leaves edit mode', async () => {
    const { result } = setup(['1', '2', '3'], '20');

    act(() => {
      result.current.changeSelecting(true);
      result.current.toggle('1');
      result.current.toggle('3');
    });
    act(() => {
      result.current.moveSelected();
    });

    expect(lastModal.modalType).toBe('DM_CATEGORY_MOVE');
    expect(lastModal.modalProps.count).toBe(2);
    expect(lastModal.modalProps.excludeId).toBe('20');

    act(() => {
      (lastModal.modalProps.onMove as (id: string) => void)('10');
    });
    await flush();

    expect(apiSetDmRoomsCategory).toHaveBeenCalledTimes(1);
    expect(apiSetDmRoomsCategory).toHaveBeenCalledWith(['1', '3'], '10');
    expect(result.current.selecting).toBe(false);
    expect(result.current.selected).toEqual([]);
    expect(dispatched).toContainEqual(
      expect.objectContaining({
        type: 'alerts/show',
        payload: expect.objectContaining({
          values: { count: 2, name: 'Friends' },
        }) as unknown,
      }),
    );
  });

  it('removes the selected rooms from their folders with a null category', async () => {
    const { result } = setup(['1', '2']);

    act(() => {
      result.current.changeSelecting(true);
      result.current.selectAll();
    });
    act(() => {
      result.current.removeSelected();
    });
    await flush();

    expect(apiSetDmRoomsCategory).toHaveBeenCalledWith(['1', '2'], null);
    expect(result.current.selecting).toBe(false);
  });

  it('stays in edit mode with the selection kept when the request fails', async () => {
    apiSetDmRoomsCategory.mockImplementation(() =>
      Promise.reject(new Error('boom')),
    );
    const { result } = setup(['1', '2']);

    act(() => {
      result.current.changeSelecting(true);
      result.current.toggle('1');
    });
    act(() => {
      result.current.removeSelected();
    });
    await flush();

    expect(result.current.selecting).toBe(true);
    expect(result.current.selected).toEqual(['1']);
    expect(result.current.busy).toBe(false);
  });

  it('splits more rooms than the server limit into several requests', async () => {
    const ids = Array.from({ length: BATCH_LIMIT + 5 }, (_, i) =>
      String(i + 1),
    );
    const { result } = setup(ids);

    act(() => {
      result.current.changeSelecting(true);
      result.current.selectAll();
    });
    act(() => {
      result.current.removeSelected();
    });
    await flush();
    await flush();

    expect(apiSetDmRoomsCategory).toHaveBeenCalledTimes(2);
    expect(apiSetDmRoomsCategory.mock.calls[0]?.[0]).toHaveLength(BATCH_LIMIT);
    expect(apiSetDmRoomsCategory.mock.calls[1]?.[0]).toHaveLength(5);
  });

  it('clears the selection when the folder tab changes', () => {
    const { result, rerender } = setup(['1', '2'], null);

    act(() => {
      result.current.changeSelecting(true);
      result.current.toggle('1');
    });
    rerender({ ids: ['1', '2'], active: '10' });

    expect(result.current.selected).toEqual([]);
  });
});
