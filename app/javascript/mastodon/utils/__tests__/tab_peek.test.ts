import { peekBox, peekShift } from '../tab_peek';

describe('peekBox', () => {
  it('cuts the window from under the header to the bottom of the screen, in page coordinates', () => {
    expect(peekBox(97, 97, 800)).toEqual({ top: 0, height: 703 });
  });

  it('starts higher in the page when the page has scrolled up past the header', () => {
    expect(peekBox(-400, 0, 800)).toEqual({ top: 400, height: 800 });
  });

  it('never has a negative height', () => {
    expect(peekBox(0, 900, 800).height).toBe(0);
  });
});

describe('peekShift', () => {
  it('moves the content by minus the scroll that the remembered post needs', () => {
    expect(
      peekShift({ scrollDelta: 820, contentTopAtScrollZero: 100, clipTop: 0 }),
    ).toBe(-820);
  });

  it('lets a post that sits above its remembered place move down', () => {
    expect(
      peekShift({ scrollDelta: -30, contentTopAtScrollZero: 100, clipTop: 0 }),
    ).toBe(30);
  });

  it('shows the very top when nothing was remembered', () => {
    expect(
      peekShift({ scrollDelta: null, contentTopAtScrollZero: 97, clipTop: 0 }),
    ).toBe(97);
  });

  it('accounts for the header that already covers the top of the box', () => {
    expect(
      peekShift({ scrollDelta: null, contentTopAtScrollZero: -303 + 400, clipTop: 97 }),
    ).toBe(0);
  });
});
