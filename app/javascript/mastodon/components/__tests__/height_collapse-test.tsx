import { act, fireEvent, render, screen } from '@testing-library/react';

import { HeightCollapse } from '../height_collapse';

describe('HeightCollapse', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing while closed', () => {
    render(<HeightCollapse open={false}>panel</HeightCollapse>);

    expect(screen.queryByText('panel')).toBeNull();
  });

  it('mounts closed first and then expands, so the height can animate', () => {
    const { container, rerender } = render(
      <HeightCollapse open={false}>panel</HeightCollapse>,
    );

    rerender(<HeightCollapse open>panel</HeightCollapse>);

    const box = container.querySelector('.lw-height-collapse');
    expect(screen.getByText('panel')).toBeTruthy();
    expect(box?.classList.contains('lw-height-collapse--open')).toBe(true);
    expect(box?.hasAttribute('inert')).toBe(false);
  });

  it('keeps the content while collapsing and drops it when the transition ends', () => {
    const { container, rerender } = render(
      <HeightCollapse open>panel</HeightCollapse>,
    );

    rerender(<HeightCollapse open={false}>panel</HeightCollapse>);

    const box = container.querySelector('.lw-height-collapse');
    expect(screen.getByText('panel')).toBeTruthy();
    expect(box?.classList.contains('lw-height-collapse--open')).toBe(false);
    expect(box?.hasAttribute('inert')).toBe(true);

    if (box) fireEvent.transitionEnd(box);
    expect(screen.queryByText('panel')).toBeNull();
  });

  it('ignores transitions that bubble up from inside the panel', () => {
    const { rerender } = render(
      <HeightCollapse open>
        <span>panel</span>
      </HeightCollapse>,
    );

    rerender(
      <HeightCollapse open={false}>
        <span>panel</span>
      </HeightCollapse>,
    );
    fireEvent.transitionEnd(screen.getByText('panel'));

    expect(screen.getByText('panel')).toBeTruthy();
  });

  it('still drops the content when no transition end arrives', () => {
    vi.useFakeTimers();
    const { rerender } = render(<HeightCollapse open>panel</HeightCollapse>);

    rerender(<HeightCollapse open={false}>panel</HeightCollapse>);
    act(() => {
      vi.advanceTimersByTime(700);
    });

    expect(screen.queryByText('panel')).toBeNull();
  });
});
