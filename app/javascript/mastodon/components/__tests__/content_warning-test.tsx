import { render } from 'mastodon/test_helpers';

import { ContentWarning } from '../content_warning';
import { HighlightQueryContext } from '../highlight_query_context';

describe('<ContentWarning /> highlighting', () => {
  it('marks the search query inside the warning text', () => {
    const { container } = render(
      <HighlightQueryContext.Provider value='스포'>
        <ContentWarning text='스포일러 주의' />
      </HighlightQueryContext.Provider>,
    );

    expect(container.querySelector('mark')?.textContent).toBe('스포');
  });

  it('leaves the warning untouched outside search results', () => {
    const { container } = render(<ContentWarning text='스포일러 주의' />);

    expect(container.querySelector('mark')).toBeNull();
    expect(container.textContent).toContain('스포일러 주의');
  });
});
