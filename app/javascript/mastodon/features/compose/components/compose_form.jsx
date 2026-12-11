import PropTypes from 'prop-types';
import { createRef, Fragment } from 'react';
import { createPortal } from 'react-dom';

import { defineMessages, injectIntl, FormattedMessage } from 'react-intl';

import classNames from 'classnames';

import ImmutablePropTypes from 'react-immutable-proptypes';
import ImmutablePureComponent from 'react-immutable-pure-component';

import VisibilityIcon from '@/styles/bird-theme-svg/eye.svg?react';
import { IconButton } from 'mastodon/components/icon_button';
import { missingAltTextModal } from 'mastodon/initial_state';

import AutosuggestInput from '../../../components/autosuggest_input';
import AutosuggestTextarea from '../../../components/autosuggest_textarea';
import { Button } from '../../../components/button';
import EmojiPickerDropdown from '../containers/emoji_picker_dropdown_container';
import PollButtonContainer from '../containers/poll_button_container';
import SpoilerButtonContainer from '../containers/spoiler_button_container';
import UploadButtonContainer from '../containers/upload_button_container';
import { countableText } from '../util/counter';
import { graphemeLength } from '../util/grapheme_length';
import { measureStatusText, planComposeSplit } from '../util/split_long_text';

import { CharacterCounter } from './character_counter';
import { EditIndicator } from './edit_indicator';
import { FormattingPreview, hasFormatting } from './formatting_preview';
import { FormattingToolbar } from './formatting_toolbar';
import { LanguageDropdown } from './language_dropdown';
import { NavigationBar } from './navigation_bar';
import { PollForm } from "./poll_form";
import { ReplyIndicator } from './reply_indicator';
import { ScheduleButton } from './schedule_button';
import { ScheduleIndicator } from './schedule_indicator';
import { SplitNotice } from './split_notice';
import { UploadForm } from './upload_form';
import { Warning } from './warning';

const allowedAroundShortCode = '><\u0085\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u202f\u205f\u3000\u2028\u2029\u0009\u000a\u000b\u000c\u000d';

const messages = defineMessages({
  placeholder: { id: 'compose_form.placeholder', defaultMessage: 'What is on your mind?' },
  replyPlaceholder: { id: 'compose_form.reply_placeholder', defaultMessage: 'Post your reply' },
  spoiler_placeholder: { id: 'compose_form.spoiler_placeholder', defaultMessage: 'Content warning (optional)' },
  publish: { id: 'compose_form.publish', defaultMessage: 'Post' },
  publishSplit: { id: 'compose_form.publish_split', defaultMessage: 'Post all' },
  saveChanges: { id: 'compose_form.save_changes', defaultMessage: 'Update' },
  reply: { id: 'compose_form.reply', defaultMessage: 'Reply' },
  schedule: { id: 'compose_form.schedule', defaultMessage: 'Schedule' },
  scheduleReply: { id: 'compose_form.schedule_reply', defaultMessage: 'Schedule reply' },
  updateSchedule: { id: 'compose_form.update_schedule', defaultMessage: 'Update scheduled post' },
  previewToggle: { id: 'compose_form.preview.title', defaultMessage: 'Formatting preview' },
});

const PREVIEW_OPEN_KEY = 'mastodon:compose_formatting_preview';

let previewIdCounter = 0;

const readPreviewOpen = () => {
  try {
    return window.localStorage.getItem(PREVIEW_OPEN_KEY) === '1';
  } catch {
    return false;
  }
};

const writePreviewOpen = (open) => {
  try {
    window.localStorage.setItem(PREVIEW_OPEN_KEY, open ? '1' : '0');
  } catch {
  }
};

class ComposeForm extends ImmutablePureComponent {
  static propTypes = {
    intl: PropTypes.object.isRequired,
    text: PropTypes.string.isRequired,
    replyMentions: ImmutablePropTypes.list,
    replyCandidates: ImmutablePropTypes.list,
    onOpenReplyRecipients: PropTypes.func,
    suggestions: ImmutablePropTypes.list,
    spoiler: PropTypes.bool,
    privacy: PropTypes.string,
    spoilerText: PropTypes.string,
    focusDate: PropTypes.instanceOf(Date),
    caretPosition: PropTypes.number,
    preselectDate: PropTypes.instanceOf(Date),
    isSubmitting: PropTypes.bool,
    isChangingUpload: PropTypes.bool,
    isEditing: PropTypes.bool,
    isUploading: PropTypes.bool,
    onChange: PropTypes.func.isRequired,
    onSubmit: PropTypes.func.isRequired,
    onClearSuggestions: PropTypes.func.isRequired,
    onFetchSuggestions: PropTypes.func.isRequired,
    onSuggestionSelected: PropTypes.func.isRequired,
    onChangeSpoilerText: PropTypes.func.isRequired,
    onPaste: PropTypes.func.isRequired,
    onPickEmoji: PropTypes.func.isRequired,
    autoFocus: PropTypes.bool,
    withoutNavigation: PropTypes.bool,
    submitContainer: PropTypes.instanceOf(typeof Element === 'undefined' ? Object : Element),
    sheet: PropTypes.bool,
    accessoryContainer: PropTypes.instanceOf(typeof Element === 'undefined' ? Object : Element),
    anyMedia: PropTypes.bool,
    missingAltText: PropTypes.bool,
    isInReply: PropTypes.bool,
    isScheduled: PropTypes.bool,
    isEditingScheduled: PropTypes.bool,
    singleColumn: PropTypes.bool,
    lang: PropTypes.string,
    maxChars: PropTypes.number,
  };

  static defaultProps = {
    autoFocus: false,
  };

  state = {
    highlighted: false,
    previewOpen: readPreviewOpen(),
  };

  handleTogglePreview = () => {
    const previewOpen = !this.state.previewOpen;

    writePreviewOpen(previewOpen);
    this.setState({ previewOpen });
  };

  constructor(props) {
    super(props);
    this.textareaRef = createRef(null);
    this.formId = `compose-form-${Math.random().toString(36).slice(2, 10)}`;
    previewIdCounter += 1;
    this.previewId = `compose-formatting-preview-${previewIdCounter}`;
  }

  handleChange = (e) => {
    this.props.onChange(e.target.value);
  };

  handleKeyDown = (e) => {
    if (e.keyCode === 13 && (e.ctrlKey || e.metaKey)) {
      this.handleSubmit();
    }
  };

  // The handles live outside the box but still go out with the post, so they
  // have to be counted or the server would reject a status the counter called
  // short enough.
  replyMentionsPrefix = () => {
    const mentions = this.props.replyMentions;

    return mentions && !mentions.isEmpty() ? `${mentions.map(acct => `@${acct}`).join(' ')} ` : '';
  };

  getFulltextForCharacterCounting = () => {
    return [this.props.spoiler? this.props.spoilerText: '', countableText(this.replyMentionsPrefix() + this.props.text)].join('');
  };

  getSplitPlan = () => {
    const { isEditing, isScheduled, isEditingScheduled, text, spoiler, spoilerText, maxChars, privacy } = this.props;

    if (isEditing || isScheduled || isEditingScheduled) return undefined;

    const input = { text, replyPrefix: this.replyMentionsPrefix(), spoilerText: spoiler ? spoilerText : '', maxChars, visibility: privacy };
    const last = this.splitCache;

    if (last && Object.keys(input).every(key => last.input[key] === input[key])) return last.plan;

    const plan = planComposeSplit(input);
    this.splitCache = { input, plan };
    return plan;
  };

  canSubmit = () => {
    const { isSubmitting, isChangingUpload, isUploading, anyMedia, maxChars } = this.props;
    const fulltext = this.getFulltextForCharacterCounting();
    const isOnlyWhitespace = fulltext.trim().length === 0;
    const tooLong = graphemeLength(fulltext) > maxChars && !Array.isArray(this.getSplitPlan());

    return !(isSubmitting || isUploading || isChangingUpload || tooLong || (isOnlyWhitespace && !anyMedia));
  };

  renderCharacterCounter = () => {
    const { maxChars, spoiler, spoilerText } = this.props;
    const plan = this.getSplitPlan();

    if (!Array.isArray(plan)) {
      return <CharacterCounter max={maxChars} text={this.getFulltextForCharacterCounting()} />;
    }

    const spoilerLength = spoiler ? graphemeLength(spoilerText) : 0;

    return <CharacterCounter max={maxChars - spoilerLength} text={plan[plan.length - 1]} measure={measureStatusText} />;
  };

  handleSubmit = (e) => {
    if (this.props.text !== this.textareaRef.current.value) {
      // Something changed the text inside the textarea (e.g. browser extensions like Grammarly)
      // Update the state to match the current text
      this.props.onChange(this.textareaRef.current.value);
    }

    if (!this.canSubmit()) {
      return;
    }

    this.props.onSubmit(missingAltTextModal && this.props.missingAltText && this.props.privacy !== 'direct');

    if (e) {
      e.preventDefault();
    }
  };

  onSuggestionsClearRequested = () => {
    this.props.onClearSuggestions();
  };

  onSuggestionsFetchRequested = (token) => {
    this.props.onFetchSuggestions(token);
  };

  onSuggestionSelected = (tokenStart, token, value) => {
    this.props.onSuggestionSelected(tokenStart, token, value, ['text']);
  };

  onSpoilerSuggestionSelected = (tokenStart, token, value) => {
    this.props.onSuggestionSelected(tokenStart, token, value, ['spoiler_text']);
  };

  handleChangeSpoilerText = (e) => {
    this.props.onChangeSpoilerText(e.target.value);
  };

  handleFocus = () => {
    if (this.composeForm && !this.props.singleColumn) {
      const { left, right } = this.composeForm.getBoundingClientRect();
      if (left < 0 || right > (window.innerWidth || document.documentElement.clientWidth)) {
        this.composeForm.scrollIntoView();
      }
    }
  };

  componentDidMount () {
    this._updateFocusAndSelection({ });
  }

  componentWillUnmount () {
    if (this.timeout) clearTimeout(this.timeout);
  }

  componentDidUpdate (prevProps) {
    this._updateFocusAndSelection(prevProps);
  }

  _updateFocusAndSelection = (prevProps) => {
    // This statement does several things:
    // - If we're beginning a reply, and,
    //     - Replying to zero or one users, places the cursor at the end of the textbox.
    //     - Replying to more than one user, selects any usernames past the first;
    //       this provides a convenient shortcut to drop everyone else from the conversation.
    if (this.props.focusDate && this.props.focusDate !== prevProps.focusDate) {
      let selectionEnd, selectionStart;

      if (this.props.preselectDate !== prevProps.preselectDate && this.props.isInReply) {
        selectionEnd   = this.props.text.length;
        selectionStart = this.props.text.search(/\s/) + 1;
      } else if (typeof this.props.caretPosition === 'number') {
        selectionStart = this.props.caretPosition;
        selectionEnd   = this.props.caretPosition;
      } else {
        selectionEnd   = this.props.text.length;
        selectionStart = selectionEnd;
      }

      // Because of the wicg-inert polyfill, the activeElement may not be
      // immediately selectable, we have to wait for observers to run, as
      // described in https://github.com/WICG/inert#performance-and-gotchas
      Promise.resolve().then(() => {
        this.textareaRef.current.setSelectionRange(selectionStart, selectionEnd);
        this.textareaRef.current.focus();
        this.setState({ highlighted: true });
        this.timeout = setTimeout(() => this.setState({ highlighted: false }), 700);
      }).catch(console.error);
    } else if(prevProps.isSubmitting && !this.props.isSubmitting) {
      this.textareaRef.current.focus();
    } else if (this.props.spoiler !== prevProps.spoiler) {
      const mediaJustAdded = this.props.anyMedia && !prevProps.anyMedia;

      if (this.props.spoiler && !mediaJustAdded) {
        this.spoilerText.input.focus();
      } else if (prevProps.spoiler) {
        this.textareaRef.current.focus();
      }
    }
  };

  setSpoilerText = (c) => {
    this.spoilerText = c;
  };

  setRef = c => {
    this.composeForm = c;
  };

  submitLabel = () => {
    const { intl, isEditing, isEditingScheduled, isScheduled, isInReply } = this.props;
    const plan = this.getSplitPlan();

    if (isEditing) return intl.formatMessage(messages.saveChanges);
    if (isEditingScheduled) return intl.formatMessage(messages.updateSchedule);
    if (isScheduled) return intl.formatMessage(isInReply ? messages.scheduleReply : messages.schedule);
    if (Array.isArray(plan)) return intl.formatMessage(messages.publishSplit);

    return intl.formatMessage(isInReply ? messages.reply : messages.publish);
  };

  handleEmojiPick = (data) => {
    const { text }     = this.props;
    const position     = this.textareaRef.current.selectionStart;
    const needsSpace   = data.custom && position > 0 && !allowedAroundShortCode.includes(text[position - 1]);

    this.props.onPickEmoji(position, data, needsSpace);
  };

  renderSubmitButton () {
    return (
      <Button
        type='submit'
        form={this.formId}
        compact
        text={this.submitLabel()}
        disabled={!this.canSubmit()}
      />
    );
  }

  renderSubmit () {
    const { submitContainer } = this.props;
    const submitButton = this.renderSubmitButton();

    return submitContainer ? createPortal(submitButton, submitContainer) : (
      <div className='compose-form__submit'>{submitButton}</div>
    );
  }

  renderReplyMentions () {
    const { replyCandidates, replyMentions, onOpenReplyRecipients } = this.props;
    if (!replyCandidates || replyCandidates.isEmpty()) return null;

    return (
      <div className='compose-form__reply-mentions'>
        <button
          type='button'
          className='compose-form__reply-mentions__button'
          aria-haspopup='dialog'
          onClick={onOpenReplyRecipients}
        >
          {!replyMentions || replyMentions.isEmpty() ? (
            <FormattedMessage
              id='compose_form.replying_to_nobody'
              defaultMessage='Replying to no one'
            />
          ) : (
            <FormattedMessage
              id='compose_form.replying_to'
              defaultMessage='Replying to {mentions}'
              values={{
                mentions: replyMentions.map((acct, index) => (
                  <Fragment key={acct}>
                    {index > 0 && ' '}
                    <span className='compose-form__reply-mentions__acct'>@{acct}</span>
                  </Fragment>
                )).toArray(),
              }}
            />
          )}
        </button>
      </div>
    );
  }

  renderSpoilerInput () {
    if (!this.props.spoiler) return null;

    return (
      <div className='spoiler-input'>
        <div className='spoiler-input__border' />

        <AutosuggestInput
          placeholder={this.props.intl.formatMessage(messages.spoiler_placeholder)}
          value={this.props.spoilerText}
          disabled={this.props.isSubmitting}
          onChange={this.handleChangeSpoilerText}
          onKeyDown={this.handleKeyDown}
          ref={this.setSpoilerText}
          suggestions={this.props.suggestions}
          onSuggestionsFetchRequested={this.onSuggestionsFetchRequested}
          onSuggestionsClearRequested={this.onSuggestionsClearRequested}
          onSuggestionSelected={this.onSpoilerSuggestionSelected}
          searchTokens={[':']}
          id='cw-spoiler-input'
          className='spoiler-input__input'
          lang={this.props.lang}
          spellCheck
        />

        <div className='spoiler-input__border' />
      </div>
    );
  }

  renderTextarea () {
    const { intl, onPaste, autoFocus, isInReply } = this.props;

    return (
      <>
        <AutosuggestTextarea
          ref={this.textareaRef}
          placeholder={intl.formatMessage(isInReply ? messages.replyPlaceholder : messages.placeholder)}
          disabled={this.props.isSubmitting}
          value={this.props.text}
          onChange={this.handleChange}
          suggestions={this.props.suggestions}
          onFocus={this.handleFocus}
          onKeyDown={this.handleKeyDown}
          onSuggestionsFetchRequested={this.onSuggestionsFetchRequested}
          onSuggestionsClearRequested={this.onSuggestionsClearRequested}
          onSuggestionSelected={this.onSuggestionSelected}
          onPaste={onPaste}
          autoFocus={autoFocus}
          lang={this.props.lang}
        />

        <FormattingToolbar textareaRef={this.textareaRef} />
      </>
    );
  }

  renderPreview () {
    if (!this.state.previewOpen) return null;

    return (
      <FormattingPreview
        id={this.previewId}
        text={this.props.text}
        spoilerText={this.props.spoiler ? this.props.spoilerText : ''}
      />
    );
  }

  renderPreviewToggle () {
    return (
      <IconButton
        icon='visibility'
        iconComponent={VisibilityIcon}
        title={this.props.intl.formatMessage(messages.previewToggle)}
        active={this.state.previewOpen}
        expanded={this.state.previewOpen}
        ariaControls={this.state.previewOpen ? this.previewId : undefined}
        className={classNames({ 'compose-form__preview-toggle--suggested': !this.state.previewOpen && hasFormatting(this.props.text) })}
        onClick={this.handleTogglePreview}
        inverted
      />
    );
  }

  renderSplitNotice () {
    const plan = this.getSplitPlan();
    return plan !== undefined && <SplitNotice parts={plan} />;
  }

  renderSheet () {
    const { accessoryContainer } = this.props;
    const accessory = (
      <div className='compose-form__accessory'>
        <UploadButtonContainer />
        <PollButtonContainer />
        <SpoilerButtonContainer />
        <EmojiPickerDropdown onPickEmoji={this.handleEmojiPick} placement='top' />
        {this.renderPreviewToggle()}
        {/* Already-published posts cannot be scheduled. */}
        <ScheduleButton disabled={this.props.isEditing} />
        <div className='compose-form__accessory__counter'>{this.renderCharacterCounter()}</div>
      </div>
    );

    return (
      <form className='compose-form compose-form--sheet' id={this.formId} onSubmit={this.handleSubmit}>
        <div className={classNames('compose-form__highlightable', { active: this.state.highlighted })} ref={this.setRef}>
          <div className='compose-form__scrollable'>
            <EditIndicator />
            <ScheduleIndicator />
            {this.renderReplyMentions()}
            {this.renderSpoilerInput()}
            {this.renderTextarea()}
          </div>

          {this.renderPreview()}
          <PollForm />
          <UploadForm />
          {this.renderSplitNotice()}
        </div>

        <Warning />

        <div className='compose-form__reply-to'>
          <ReplyIndicator />
        </div>

        {this.renderSubmit()}
        {accessoryContainer && createPortal(accessory, accessoryContainer)}
      </form>
    );
  }

  render () {
    if (this.props.sheet) return this.renderSheet();

    const { withoutNavigation } = this.props;
    const { highlighted } = this.state;

    return (
      <form className='compose-form' id={this.formId} onSubmit={this.handleSubmit}>
        <ReplyIndicator />
        {!withoutNavigation && <NavigationBar />}
        <Warning />

        {/* Sits above the box rather than inside it: this names who the reply
            goes to, it is not part of what is being written. Keeping it out
            also leaves the box its own background and rounded top corners. */}
        {this.renderReplyMentions()}

        <div className={classNames('compose-form__highlightable', { active: highlighted })} ref={this.setRef}>
          <div className='compose-form__scrollable'>
            <EditIndicator />
            <ScheduleIndicator />
            {this.renderSpoilerInput()}
            {this.renderTextarea()}
          </div>

          {this.renderPreview()}

          <UploadForm />
          <PollForm />

          {this.renderSplitNotice()}

          <div className='compose-form__footer'>
            <div className='compose-form__actions'>
              <div className='compose-form__buttons'>
                <UploadButtonContainer />
                <PollButtonContainer />
                <SpoilerButtonContainer />
                <EmojiPickerDropdown onPickEmoji={this.handleEmojiPick} />
                {this.renderPreviewToggle()}
                {/* Already-published posts cannot be scheduled. */}
                <ScheduleButton disabled={this.props.isEditing} />
                {this.renderCharacterCounter()}
              </div>

              {this.renderSubmit()}
            </div>
          </div>
        </div>
      </form>
    );
  }

}

export default injectIntl(ComposeForm);
