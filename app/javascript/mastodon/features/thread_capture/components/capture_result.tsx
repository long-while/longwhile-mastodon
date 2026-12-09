import { useEffect, useState } from 'react';

import { useIntl } from 'react-intl';

import { messages } from '../messages';

const useObjectUrls = (files: readonly File[]) => {
  const [urls, setUrls] = useState<string[]>([]);

  useEffect(() => {
    const created = files.map((file) => URL.createObjectURL(file));
    setUrls(created);
    return () => {
      created.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, [files]);

  return urls;
};

export const CaptureResult: React.FC<{ files: readonly File[] }> = ({
  files,
}) => {
  const intl = useIntl();
  const urls = useObjectUrls(files);
  const isHtml = files[0]?.type === 'text/html';

  if (isHtml) {
    return (
      <div className='thread-capture-modal__result'>
        {urls[0] && files[0] && (
          <a
            className='thread-capture-modal__result-link'
            href={urls[0]}
            download={files[0].name}
            target='_blank'
            rel='noopener noreferrer'
          >
            {intl.formatMessage(messages.resultOpenHtml)}
          </a>
        )}
      </div>
    );
  }

  return (
    <div className='thread-capture-modal__result'>
      <p className='lw-modal__hint'>
        {intl.formatMessage(messages.resultHint)}
        {files.length > 1 &&
          ` ${intl.formatMessage(messages.resultPages, { count: files.length })}`}
      </p>
      {urls.map((url, index) => (
        <img
          key={url}
          className='thread-capture-modal__result-image'
          src={url}
          alt={files[index]?.name ?? ''}
        />
      ))}
    </div>
  );
};
