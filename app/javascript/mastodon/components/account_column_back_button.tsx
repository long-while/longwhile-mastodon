import { FormattedMessage } from 'react-intl';

import { ColumnBackButton } from 'mastodon/components/column_back_button';
import { useAppSelector } from 'mastodon/store';

export type AccountColumnSection = 'followers' | 'following';

const Subtitle: React.FC<{ section: AccountColumnSection }> = ({ section }) =>
  section === 'followers' ? (
    <FormattedMessage id='account.followers' defaultMessage='Followers' />
  ) : (
    <FormattedMessage id='account.following' defaultMessage='Following' />
  );

export const AccountColumnBackButton: React.FC<{
  accountId?: string;
  section: AccountColumnSection;
}> = ({ accountId, section }) => {
  const account = useAppSelector((state) =>
    accountId ? state.accounts.get(accountId) : undefined,
  );

  if (!account) return <ColumnBackButton />;

  return (
    <ColumnBackButton
      title={
        <bdi dangerouslySetInnerHTML={{ __html: account.display_name_html }} />
      }
      subtitle={<Subtitle section={section} />}
    />
  );
};
