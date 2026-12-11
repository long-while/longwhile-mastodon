import { useRef, useState, useEffect } from 'react';

import { FormattedMessage, defineMessages } from 'react-intl';

import { AxiosError } from 'axios';

import { showAlert, showAlertForError } from 'mastodon/actions/alerts';
import api from 'mastodon/api';
import { CopyPasteText } from 'mastodon/components/copy_paste_text';
import { ModalShell } from 'mastodon/components/modal_shell';
import { useAppDispatch } from 'mastodon/store';

const messages = defineMessages({
  privateUnavailable: {
    id: 'embed.private_unavailable',
    defaultMessage: "Private posts can't be embedded.",
  },
});

interface OEmbedResponse {
  html: string;
}

const EmbedModal: React.FC<{
  id: string;
  onClose: () => void;
}> = ({ id, onClose }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval>>();
  const [oembed, setOembed] = useState<OEmbedResponse | null>(null);
  const dispatch = useAppDispatch();

  useEffect(() => {
    api()
      .get(`/api/web/embeds/${id}`)
      .then((res) => {
        const data = res.data as OEmbedResponse;

        setOembed(data);

        const iframeDocument = iframeRef.current?.contentWindow?.document;

        if (!iframeDocument) {
          return '';
        }

        iframeDocument.open();
        iframeDocument.write(data.html);
        iframeDocument.close();

        iframeDocument.body.style.margin = '0px';

        // This is our best chance to ensure the parent iframe has the correct height...
        intervalRef.current = setInterval(
          () =>
            window.requestAnimationFrame(() => {
              if (iframeRef.current) {
                iframeRef.current.width = `${iframeDocument.body.scrollWidth}px`;
                iframeRef.current.height = `${iframeDocument.body.scrollHeight}px`;
              }
            }),
          100,
        );

        return '';
      })
      .catch((error: unknown) => {
        if (error instanceof AxiosError && error.response?.status === 404) {
          dispatch(showAlert({ message: messages.privateUnavailable }));
          return;
        }

        dispatch(showAlertForError(error));
      });
  }, [dispatch, id, setOembed]);

  useEffect(
    () => () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    },
    [],
  );

  return (
    <ModalShell
      className='embed-modal'
      onClose={onClose}
      title={
        <FormattedMessage id='status.embed' defaultMessage='Get embed code' />
      }
    >
      <p className='lw-modal__hint'>
        <FormattedMessage
          id='embed.instructions'
          defaultMessage='Embed this status on your website by copying the code below.'
        />
      </p>

      <CopyPasteText value={oembed?.html ?? ''} />

      <p className='lw-modal__hint'>
        <FormattedMessage
          id='embed.preview'
          defaultMessage='Here is what it will look like:'
        />
      </p>

      <iframe
        // eslint-disable-next-line @typescript-eslint/no-deprecated
        frameBorder='0'
        ref={iframeRef}
        sandbox='allow-scripts allow-same-origin'
        title='Preview'
      />
    </ModalShell>
  );
};

// eslint-disable-next-line import/no-default-export
export default EmbedModal;
