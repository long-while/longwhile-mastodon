import { render, screen } from 'mastodon/test_helpers';

import {
  InstallGuideModal,
  safariUrlFor,
} from '../components/install_guide_modal';

vi.mock('mastodon/components/modal_shell', () => ({
  ModalShell: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
}));

describe('<InstallGuideModal />', () => {
  it('walks iOS users through the Share menu by default', () => {
    render(<InstallGuideModal onClose={vi.fn()} />);

    expect(screen.getByText(/next to the address bar/)).toBeTruthy();
    expect(screen.getByText(/Choose the Share button/)).toBeTruthy();
    expect(screen.queryByText(/⋮ menu/)).toBeNull();
    expect(screen.queryByText(/new icon on your home screen/)).toBeNull();
  });

  it('links to the same page opened in Safari', () => {
    render(<InstallGuideModal onClose={vi.fn()} />);

    const link = screen.getByRole('link', { name: /Open this page in Safari/ });
    expect(link.getAttribute('href')).toBe(safariUrlFor(window.location.href));
    expect(link.getAttribute('href')).toMatch(/^x-safari-https?:\/\//);
  });

  it('rewrites http and https URLs to the Safari scheme', () => {
    expect(safariUrlFor('https://longwhile.xyz/home?x=1')).toBe(
      'x-safari-https://longwhile.xyz/home?x=1',
    );
    expect(safariUrlFor('http://localhost:3000/')).toBe(
      'x-safari-http://localhost:3000/',
    );
  });

  it('walks Android users through the browser menu', () => {
    render(<InstallGuideModal onClose={vi.fn()} platform='android' />);

    expect(screen.getByText(/⋮ menu/)).toBeTruthy();
    expect(screen.getByText(/Samsung Internet/)).toBeTruthy();
    expect(screen.queryByText(/Choose the Share button/)).toBeNull();
  });
});
