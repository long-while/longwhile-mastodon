import type { ReactNode } from 'react';

import { Link } from 'react-router-dom';

import { isStandaloneDisplay } from 'mastodon/utils/display_mode';

export const InAppPermalink: React.FC<{
  to: string;
  className: string;
  children: ReactNode;
}> = ({ to, className, children }) =>
  isStandaloneDisplay() ? (
    <Link className={className} to={to}>
      {children}
    </Link>
  ) : (
    <a
      className={className}
      href={to}
      target='_blank'
      rel='noopener noreferrer'
    >
      {children}
    </a>
  );
