import { IntlProvider } from 'react-intl';

import { render, screen } from '@testing-library/react';

import { ModerationWarning } from '../moderation_warning';

describe('ModerationWarning', () => {
  it('opens the strike page in the same window', () => {
    render(
      <IntlProvider locale='ko' messages={{}}>
        <ModerationWarning action='none' id='7' />
      </IntlProvider>,
    );

    const link = screen.getByRole('link');

    expect(link.getAttribute('href')).toBe('/disputes/strikes/7');
    expect(link.hasAttribute('target')).toBe(false);
  });
});
