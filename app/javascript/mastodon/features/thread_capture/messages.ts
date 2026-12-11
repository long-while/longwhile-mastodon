import { defineMessages } from 'react-intl';

export const messages = defineMessages({
  title: { id: 'thread_capture.title', defaultMessage: 'Capture conversation' },
  footer: {
    id: 'thread_capture.footer',
    defaultMessage: 'Mastodon Longwhile Edition {domain}',
  },
  rangeLabel: { id: 'thread_capture.range', defaultMessage: 'Range' },
  rangeThread: {
    id: 'thread_capture.range.thread',
    defaultMessage: 'Whole thread',
  },
  rangeUpto: {
    id: 'thread_capture.range.upto',
    defaultMessage: 'Up to this post',
  },
  rangeCustom: {
    id: 'thread_capture.range.custom',
    defaultMessage: 'Choose posts',
  },
  optionsLabel: { id: 'thread_capture.options', defaultMessage: 'Options' },
  optionMedia: {
    id: 'thread_capture.option.media',
    defaultMessage: 'Include media',
  },
  optionAnonymize: {
    id: 'thread_capture.option.anonymize',
    defaultMessage: 'Hide names and handles',
  },
  optionTime: { id: 'thread_capture.option.time', defaultMessage: 'Show time' },
  optionEmbed: {
    id: 'thread_capture.option.embed_images',
    defaultMessage: 'Put images inside the HTML file',
  },
  preview: { id: 'thread_capture.preview', defaultMessage: 'Preview' },
  savePng: { id: 'thread_capture.save_png', defaultMessage: 'Save PNG' },
  saveHtml: { id: 'thread_capture.save_html', defaultMessage: 'Save HTML' },
  working: { id: 'thread_capture.working', defaultMessage: 'Creating…' },
  dmWarning: {
    id: 'thread_capture.dm_warning',
    defaultMessage:
      'This capture includes direct messages. Be careful who you show it to.',
  },
  loadFailed: {
    id: 'thread_capture.load_failed',
    defaultMessage: 'Could not load the conversation.',
  },
  retry: {
    id: 'thread_capture.retry',
    defaultMessage: 'Try again',
  },
  loading: {
    id: 'thread_capture.loading',
    defaultMessage: 'Loading the conversation…',
  },
  error: {
    id: 'thread_capture.error',
    defaultMessage: 'Could not create the capture. Please try again.',
  },
  empty: {
    id: 'thread_capture.empty',
    defaultMessage: 'Choose at least one post.',
  },
  contentHidden: {
    id: 'thread_capture.content_hidden',
    defaultMessage: '(Content hidden behind a warning)',
  },
  sensitiveMedia: {
    id: 'thread_capture.sensitive_media',
    defaultMessage: 'Sensitive media',
  },
  audio: { id: 'thread_capture.audio', defaultMessage: 'Audio' },
  attachment: { id: 'thread_capture.attachment', defaultMessage: 'Attachment' },
  mediaOmitted: {
    id: 'thread_capture.media_omitted',
    defaultMessage:
      '{count, plural, one {# media attachment} other {# media attachments}} omitted',
  },
  documentTitle: {
    id: 'thread_capture.document_title',
    defaultMessage: 'Conversation capture',
  },
  resultHint: {
    id: 'thread_capture.result.hint',
    defaultMessage: 'Touch and hold the image to save it.',
  },
  resultPages: {
    id: 'thread_capture.result.pages',
    defaultMessage:
      'The conversation is long, so it was split into {count} images.',
  },
  resultShare: {
    id: 'thread_capture.result.share',
    defaultMessage: 'Share or save',
  },
  resultOpenHtml: {
    id: 'thread_capture.result.open_html',
    defaultMessage: 'Open HTML file',
  },
  back: { id: 'thread_capture.back', defaultMessage: 'Back' },
});
