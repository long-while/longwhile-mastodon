import { act, render } from 'mastodon/test_helpers';

import { DropdownMenu } from '../dropdown_menu';

const fire = (type: string, y: number | null, target: EventTarget) => {
  const event = new Event(type, { bubbles: true });
  Object.defineProperty(event, 'touches', {
    value: y === null ? [] : [{ clientX: 50, clientY: y }],
  });
  act(() => {
    target.dispatchEvent(event);
  });
};

const items = [{ text: 'Mute', action: () => undefined }];

describe('<DropdownMenu /> on touch', () => {
  let outside: HTMLElement;

  beforeEach(() => {
    outside = document.createElement('div');
    document.body.appendChild(outside);
  });

  afterEach(() => {
    outside.remove();
  });

  it('closes when a finger drags the page to scroll', () => {
    const onClose = vi.fn();
    render(
      <DropdownMenu items={items} onClose={onClose} openedViaKeyboard={false} />,
    );

    fire('touchstart', 100, outside);
    fire('touchmove', 140, outside);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open for the jitter of a tap (the click closes it and swallows the tap)', () => {
    const onClose = vi.fn();
    render(
      <DropdownMenu items={items} onClose={onClose} openedViaKeyboard={false} />,
    );

    fire('touchstart', 100, outside);
    fire('touchmove', 104, outside);

    expect(onClose).not.toHaveBeenCalled();
  });

  it('lets the menu itself scroll without closing', () => {
    const onClose = vi.fn();
    const { container } = render(
      <DropdownMenu items={items} onClose={onClose} openedViaKeyboard={false} />,
    );
    const menu = container.querySelector('.dropdown-menu__container');
    if (!menu) throw new Error('menu not rendered');

    fire('touchstart', 100, menu);
    fire('touchmove', 200, menu);

    expect(onClose).not.toHaveBeenCalled();
  });
});
