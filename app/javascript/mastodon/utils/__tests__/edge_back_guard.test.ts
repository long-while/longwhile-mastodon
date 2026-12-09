import { EDGE_GUARD_PX, installEdgeBackGuard } from '../edge_back_guard';

const touchEvent = (
  type: string,
  target: Element,
  points: { x: number; y: number }[],
  timeStamp = 0,
) => {
  const touches = points.map((p) => ({ clientX: p.x, clientY: p.y, target }));
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'touches', { value: touches });
  Object.defineProperty(event, 'timeStamp', { value: timeStamp });
  target.dispatchEvent(event);
  return event;
};

describe('installEdgeBackGuard', () => {
  let uninstall: () => void;
  let button: HTMLButtonElement;

  beforeEach(() => {
    uninstall = installEdgeBackGuard();
    button = document.createElement('button');
    document.body.appendChild(button);
  });

  afterEach(() => {
    uninstall();
    button.remove();
  });

  it('cancels a touch that starts at the left edge', () => {
    const event = touchEvent('touchstart', button, [{ x: 5, y: 100 }]);
    expect(event.defaultPrevented).toBe(true);
  });

  it('leaves touches away from the edge alone', () => {
    const event = touchEvent('touchstart', button, [
      { x: EDGE_GUARD_PX + 1, y: 100 },
    ]);
    expect(event.defaultPrevented).toBe(false);
  });

  it('leaves text fields alone', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    const event = touchEvent('touchstart', input, [{ x: 5, y: 100 }]);
    expect(event.defaultPrevented).toBe(false);
    input.remove();
  });

  it('still delivers a tap at the edge as a click', () => {
    const onClick = vi.fn();
    button.addEventListener('click', onClick);

    touchEvent('touchstart', button, [{ x: 5, y: 100 }], 0);
    touchEvent('touchend', button, [], 100);

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('gives the replacement click the tap position', () => {
    const onClick = vi.fn<(event: MouseEvent) => void>();
    button.addEventListener('click', onClick);

    touchEvent('touchstart', button, [{ x: 5, y: 100 }], 0);
    touchEvent('touchend', button, [], 100);

    expect(onClick.mock.calls[0]?.[0].clientX).toBe(5);
    expect(onClick.mock.calls[0]?.[0].clientY).toBe(100);
  });

  it('does not click after a swipe from the edge', () => {
    const onClick = vi.fn();
    button.addEventListener('click', onClick);

    touchEvent('touchstart', button, [{ x: 5, y: 100 }], 0);
    touchEvent('touchmove', button, [{ x: 80, y: 100 }], 50);
    touchEvent('touchend', button, [], 120);

    expect(onClick).not.toHaveBeenCalled();
  });

  it('stops listening once uninstalled', () => {
    uninstall();
    const event = touchEvent('touchstart', button, [{ x: 5, y: 100 }]);
    expect(event.defaultPrevented).toBe(false);
    uninstall = () => undefined;
  });
});
