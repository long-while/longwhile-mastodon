import { FormattedMessage } from 'react-intl';

import type { Archetype as ArchetypeData } from 'mastodon/models/annual_report';

export const Archetype: React.FC<{
  data: ArchetypeData;
}> = ({ data }) => {
  let label;

  switch (data) {
    case 'booster':
      label = (
        <FormattedMessage
          id='annual_report.summary.archetype.booster'
          defaultMessage='The cool-hunter'
        />
      );
      break;
    case 'replier':
      label = (
        <FormattedMessage
          id='annual_report.summary.archetype.replier'
          defaultMessage='The social butterfly'
        />
      );
      break;
    case 'pollster':
      label = (
        <FormattedMessage
          id='annual_report.summary.archetype.pollster'
          defaultMessage='The pollster'
        />
      );
      break;
    case 'lurker':
      label = (
        <FormattedMessage
          id='annual_report.summary.archetype.lurker'
          defaultMessage='The lurker'
        />
      );
      break;
    case 'oracle':
      label = (
        <FormattedMessage
          id='annual_report.summary.archetype.oracle'
          defaultMessage='The oracle'
        />
      );
      break;
  }

  return (
    <div className='annual-report__bento__box annual-report__summary__archetype'>
      <div className='annual-report__summary__archetype__label'>{label}</div>
    </div>
  );
};
