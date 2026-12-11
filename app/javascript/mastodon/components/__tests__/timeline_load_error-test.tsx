import { fireEvent, render, screen } from 'mastodon/test_helpers';

import { TimelineLoadError } from '../timeline_load_error';

describe('<TimelineLoadError />', () => {
  it('announces the failure and retries on click', () => {
    const onRetry = vi.fn();
    render(<TimelineLoadError onRetry={onRetry} />);

    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button'));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows a custom message instead of the default one', () => {
    render(<TimelineLoadError onRetry={() => {}} message='custom text' />);

    expect(screen.getByText('custom text')).toBeTruthy();
  });
});
