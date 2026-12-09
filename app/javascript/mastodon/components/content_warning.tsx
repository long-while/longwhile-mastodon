import { useContext } from 'react';

import { highlightHtml } from 'mastodon/utils/highlight_html';

import { HighlightQueryContext } from './highlight_query_context';
import { StatusBanner, BannerVariant } from './status_banner';

export const ContentWarning: React.FC<{
  text: string;
  expanded?: boolean;
  onClick?: () => void;
}> = ({ text, expanded, onClick }) => {
  const highlightQuery = useContext(HighlightQueryContext);

  return (
    <StatusBanner
      expanded={expanded}
      onClick={onClick}
      variant={BannerVariant.Warning}
    >
      <p
        dangerouslySetInnerHTML={{
          __html: highlightHtml(text, highlightQuery),
        }}
      />
    </StatusBanner>
  );
};
