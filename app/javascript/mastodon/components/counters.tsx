import type React from 'react';

import { FormattedMessage } from 'react-intl';

const dim = (chunks: React.ReactNode[]) => (
  <span className='counter-label'>{chunks}</span>
);

export const StatusesCounter = (
  displayNumber: React.ReactNode,
  pluralReady: number,
) => (
  <span className='counter'>
    <FormattedMessage
      id='account.statuses_counter'
      defaultMessage='{count, plural, one {{counter} <dim>Post</dim>} other {{counter} <dim>Posts</dim>}}'
      values={{
        count: pluralReady,
        counter: <strong>{displayNumber}</strong>,
        dim,
      }}
    />
  </span>
);

export const FollowingCounter = (
  displayNumber: React.ReactNode,
  pluralReady: number,
) => (
  <span className='counter'>
    <FormattedMessage
      id='account.following_counter'
      defaultMessage='{count, plural, one {{counter} <dim>Following</dim>} other {{counter} <dim>Following</dim>}}'
      values={{
        count: pluralReady,
        counter: <strong>{displayNumber}</strong>,
        dim,
      }}
    />
  </span>
);

export const FollowersCounter = (
  displayNumber: React.ReactNode,
  pluralReady: number,
) => (
  <span className='counter'>
    <FormattedMessage
      id='account.followers_counter'
      defaultMessage='{count, plural, one {{counter} <dim>Follower</dim>} other {{counter} <dim>Followers</dim>}}'
      values={{
        count: pluralReady,
        counter: <strong>{displayNumber}</strong>,
        dim,
      }}
    />
  </span>
);
