import { FormattedDateWrapper } from 'mastodon/components/formatted_date';
import { useAppSelector } from 'mastodon/store';

const pad2 = (n: number) => String(n).padStart(2, '0');

export const compactDate = (date: Date): string =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

export const DetailedStatusDateTime: React.FC<{ value: Date }> = ({
  value,
}) => {
  const mobile = useAppSelector(
    (state) => state.meta.get('layout') === 'mobile',
  );

  return (
    <>
      <FormattedDateWrapper value={value} hour='numeric' minute='2-digit' />
      {' · '}
      {mobile && !Number.isNaN(value.getTime()) ? (
        <time dateTime={value.toISOString()}>{compactDate(value)}</time>
      ) : (
        <FormattedDateWrapper
          value={value}
          year='numeric'
          month='long'
          day='numeric'
        />
      )}
    </>
  );
};
