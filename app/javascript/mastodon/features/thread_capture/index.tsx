import { useCallback, useMemo, useState } from 'react';

import type { IntlShape } from 'react-intl';
import { useIntl } from 'react-intl';

import ArrowBackIcon from '@/material-icons/400-24px/arrow_back.svg?react';
import { IconButton } from 'mastodon/components/icon_button';
import {
  ModalButton,
  ModalFooter,
  ModalShell,
} from 'mastodon/components/modal_shell';
import { domain } from 'mastodon/initial_state';

import type { CaptureFormOptions } from './components/capture_fields';
import {
  OptionsField,
  PickList,
  RangeField,
} from './components/capture_fields';
import { CapturePreview } from './components/capture_preview';
import { CaptureResult } from './components/capture_result';
import { messages } from './messages';
import type { CapturePost } from './model';
import { includesPrivateMessage } from './model';
import type { CaptureRange } from './range';
import { selectCaptureIds } from './range';
import type { CaptureLabels, CaptureOptions, CaptureTheme } from './render';
import { readCaptureTheme } from './render';
import type { CaptureResultState } from './use_capture_export';
import { useCaptureExport } from './use_capture_export';
import type { CaptureThread } from './use_capture_thread';
import { useCaptureThread } from './use_capture_thread';

const DEFAULT_OPTIONS: CaptureFormOptions = {
  includeMedia: true,
  anonymize: false,
  showTime: true,
  embedImages: true,
};

const captureLabels = (intl: IntlShape): CaptureLabels => ({
  contentHidden: intl.formatMessage(messages.contentHidden),
  sensitiveMedia: intl.formatMessage(messages.sensitiveMedia),
  audio: intl.formatMessage(messages.audio),
  attachment: intl.formatMessage(messages.attachment),
  mediaOmitted: (count) => intl.formatMessage(messages.mediaOmitted, { count }),
});

const useCaptureSettings = () => {
  const [range, setRange] = useState<CaptureRange>('thread');
  const [unpicked, setUnpicked] = useState<ReadonlySet<string>>(new Set());
  const [form, setForm] = useState(DEFAULT_OPTIONS);

  const togglePick = useCallback((id: string) => {
    setUnpicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const setOption = useCallback(
    (key: keyof CaptureFormOptions, checked: boolean) => {
      setForm((current) => ({ ...current, [key]: checked }));
    },
    [],
  );

  return { range, setRange, unpicked, togglePick, form, setOption };
};

const useSelectedPosts = (
  thread: CaptureThread,
  statusId: string,
  range: CaptureRange,
  unpicked: ReadonlySet<string>,
): CapturePost[] =>
  useMemo(() => {
    const byId = new Map(thread.posts.map((post) => [post.id, post]));
    const ids = selectCaptureIds({
      ancestorsIds: thread.ancestorsIds,
      statusId,
      descendantsIds: thread.descendantsIds,
      range,
      picked: new Set([...byId.keys()].filter((id) => !unpicked.has(id))),
    });
    return ids.flatMap((id) => byId.get(id) ?? []);
  }, [thread, statusId, range, unpicked]);

const ResultView: React.FC<{
  result: CaptureResultState;
  onBack: () => void;
  onShare: () => void;
  onClose: () => void;
}> = ({ result, onBack, onShare, onClose }) => {
  const intl = useIntl();

  return (
    <ModalShell
      className='thread-capture-modal'
      onClose={onClose}
      title={intl.formatMessage(messages.title)}
      leading={
        <IconButton
          className='lw-modal__back'
          title={intl.formatMessage(messages.back)}
          icon='chevron-left'
          iconComponent={ArrowBackIcon}
          onClick={onBack}
        />
      }
      footer={
        result.shareable && (
          <ModalFooter>
            <ModalButton onClick={onShare}>
              {intl.formatMessage(messages.resultShare)}
            </ModalButton>
          </ModalFooter>
        )
      }
    >
      <CaptureResult files={result.files} />
    </ModalShell>
  );
};

const PreviewSection: React.FC<{
  loading: boolean;
  loadFailed: boolean;
  onRetry: () => void;
  posts: CapturePost[];
  options: CaptureOptions;
  theme: CaptureTheme;
  labels: CaptureLabels;
}> = ({ loading, loadFailed, onRetry, posts, options, theme, labels }) => {
  const intl = useIntl();
  const title = intl.formatMessage(messages.preview);

  let body: React.ReactNode;
  if (loadFailed && posts.length <= 1) {
    body = (
      <div role='alert' className='lw-modal__empty'>
        <p>{intl.formatMessage(messages.loadFailed)}</p>
        <ModalButton variant='text' onClick={onRetry}>
          {intl.formatMessage(messages.retry)}
        </ModalButton>
      </div>
    );
  } else if (loading && posts.length <= 1) {
    body = (
      <p className='lw-modal__empty'>{intl.formatMessage(messages.loading)}</p>
    );
  } else if (posts.length === 0) {
    body = (
      <p className='lw-modal__empty'>{intl.formatMessage(messages.empty)}</p>
    );
  } else {
    body = (
      <CapturePreview
        posts={posts}
        options={options}
        theme={theme}
        labels={labels}
        footer={intl.formatMessage(messages.footer, { domain: domain ?? '' })}
        title={title}
      />
    );
  }

  return (
    <section className='thread-capture-modal__group'>
      <h3 className='thread-capture-modal__legend'>{title}</h3>
      {body}
    </section>
  );
};

export const ThreadCaptureModal: React.FC<{
  statusId: string;
  onClose: () => void;
}> = ({ statusId, onClose }) => {
  const intl = useIntl();
  const thread = useCaptureThread(statusId);
  const { range, setRange, unpicked, togglePick, form, setOption } =
    useCaptureSettings();
  const exporter = useCaptureExport(onClose);
  const theme = useMemo(() => readCaptureTheme(document.body), []);
  const labels = useMemo(() => captureLabels(intl), [intl]);
  const selected = useSelectedPosts(thread, statusId, range, unpicked);
  const { includeMedia, anonymize, showTime, embedImages } = form;
  const options = useMemo<CaptureOptions>(
    () => ({ includeMedia, anonymize, showTime }),
    [includeMedia, anonymize, showTime],
  );
  const { run, share, busy } = exporter;

  const save = useCallback(
    (kind: 'png' | 'html') => {
      const job = {
        statusId,
        posts: selected,
        options,
        theme,
        labels,
        footer: intl.formatMessage(messages.footer, { domain: domain ?? '' }),
        title: intl.formatMessage(messages.documentTitle),
      };
      void run(kind, job, embedImages);
    },
    [run, statusId, selected, options, theme, labels, intl, embedImages],
  );
  const handleSavePng = useCallback(() => {
    save('png');
  }, [save]);
  const handleSaveHtml = useCallback(() => {
    save('html');
  }, [save]);
  const handleShare = useCallback(() => {
    void share();
  }, [share]);

  if (exporter.result) {
    return (
      <ResultView
        result={exporter.result}
        onBack={exporter.clearResult}
        onShare={handleShare}
        onClose={onClose}
      />
    );
  }

  const canSave = busy === null && !thread.loading && selected.length > 0;
  const selectedIds = new Set(selected.map((post) => post.id));

  return (
    <ModalShell
      className='thread-capture-modal'
      onClose={onClose}
      title={intl.formatMessage(messages.title)}
      footer={
        <ModalFooter>
          <ModalButton disabled={!canSave} onClick={handleSaveHtml}>
            {intl.formatMessage(
              busy === 'html' ? messages.working : messages.saveHtml,
            )}
          </ModalButton>
          <ModalButton disabled={!canSave} onClick={handleSavePng}>
            {intl.formatMessage(
              busy === 'png' ? messages.working : messages.savePng,
            )}
          </ModalButton>
        </ModalFooter>
      }
    >
      {includesPrivateMessage(selected) && (
        <p className='lw-modal__hint thread-capture-modal__warning' role='note'>
          {intl.formatMessage(messages.dmWarning)}
        </p>
      )}

      <RangeField value={range} onChange={setRange} />

      {range === 'custom' && (
        <PickList
          posts={thread.posts}
          picked={selectedIds}
          onToggle={togglePick}
        />
      )}

      <OptionsField value={form} onChange={setOption} />

      {exporter.failed && (
        <p role='alert' className='thread-capture-modal__error'>
          {intl.formatMessage(messages.error)}
        </p>
      )}

      <PreviewSection
        loading={thread.loading}
        loadFailed={thread.loadFailed}
        onRetry={thread.retry}
        posts={selected}
        options={options}
        theme={theme}
        labels={labels}
      />
    </ModalShell>
  );
};

// eslint-disable-next-line import/no-default-export
export default ThreadCaptureModal;
