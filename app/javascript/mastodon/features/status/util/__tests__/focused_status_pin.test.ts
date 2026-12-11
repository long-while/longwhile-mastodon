import { FocusedStatusPin, pinDelta, spacerHeight } from '../focused_status_pin';

describe('focused_status_pin', () => {
  it('ignores sub-pixel differences', () => {
    expect(pinDelta(100.4, 100)).toBe(0);
    expect(pinDelta(160, 53)).toBe(107);
    expect(pinDelta(20, 53)).toBe(-33);
  });

  it('adds only the missing room below the focused status', () => {
    expect(spacerHeight(800, 53, 300)).toBe(447);
    expect(spacerHeight(800, 53, 2000)).toBe(0);
  });

  it('scrolls the column so the status meets the column top', () => {
    const scroller = document.createElement('div');
    const node = document.createElement('div');
    let scrollTop = 0;
    Object.defineProperty(scroller, 'scrollTop', {
      get: () => scrollTop,
      set: (v: number) => {
        scrollTop = v;
      },
    });
    scroller.getBoundingClientRect = () => ({ top: 50 }) as DOMRect;
    node.getBoundingClientRect = () => ({ top: 350 - scrollTop }) as DOMRect;

    const pin = new FocusedStatusPin({
      scroller: () => scroller,
      node: () => node,
      observe: () => null,
      spacer: () => null,
    });
    pin.start();

    expect(scrollTop).toBe(300);
    expect(pin.isActive()).toBe(true);

    window.dispatchEvent(new Event('touchstart'));
    expect(pin.isActive()).toBe(false);
  });
});
