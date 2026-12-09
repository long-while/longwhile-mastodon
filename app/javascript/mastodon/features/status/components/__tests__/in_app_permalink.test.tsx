import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { InAppPermalink } from '../in_app_permalink';

const renderLink = (standalone: boolean) => {
  Object.defineProperty(window.navigator, 'standalone', {
    configurable: true,
    value: standalone,
  });
  window.matchMedia = vi.fn(() => ({ matches: false })) as never;

  render(
    <MemoryRouter>
      <InAppPermalink className='detailed-status__datetime' to='/@alice/1'>
        시각
      </InAppPermalink>
    </MemoryRouter>,
  );

  return screen.getByRole('link', { name: '시각' });
};

describe('InAppPermalink', () => {
  afterEach(() => {
    Reflect.deleteProperty(window.navigator, 'standalone');
  });

  it('opens the post in a new tab in the browser', () => {
    const link = renderLink(false);

    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('href')).toBe('/@alice/1');
  });

  it('stays inside the home screen app', () => {
    const link = renderLink(true);

    expect(link.hasAttribute('target')).toBe(false);
    expect(link.getAttribute('href')).toBe('/@alice/1');
  });
});
