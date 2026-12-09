import { useCallback, useEffect } from 'react';

import { defineMessages, FormattedMessage, useIntl } from 'react-intl';

import classNames from 'classnames';
import { Helmet } from 'react-helmet';
import { Redirect, Route, Switch, useHistory, useRouteMatch } from 'react-router-dom';

import MessagesIcon from '@/styles/bird-theme-svg/message-circle.svg?react';
import { addColumn, moveColumn, removeColumn } from 'mastodon/actions/columns';
import { openModal } from 'mastodon/actions/modal';
import { connectDmChatStream } from 'mastodon/actions/streaming';
import { Column } from 'mastodon/components/column';
import { Icon } from 'mastodon/components/icon';
import { NotSignedInIndicator } from 'mastodon/components/not_signed_in_indicator';
import { DeckColumnControls } from 'mastodon/features/ui/components/deck_column_controls';
import { useSwipeDrawerScreen } from 'mastodon/hooks/useSwipeDrawerScreen';
import { useIdentity } from 'mastodon/identity_context';
import { dmChatEnabled } from 'mastodon/initial_state';
import { selectHasPinnedColumn } from 'mastodon/selectors/settings';
import { useAppDispatch, useAppSelector } from 'mastodon/store';

import { RoomList } from './components/room_list';
import { useMessagesLayout } from './components/shell';
import Room from './room';

const messages = defineMessages({
  title: { id: 'column.messages', defaultMessage: 'Messages' },
  compose: { id: 'messages.compose', defaultMessage: 'New message' },
});

const NoRoomSelected: React.FC = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const history = useHistory();

  const handleCompose = useCallback(() => {
    dispatch(
      openModal({
        modalType: 'DM_RECIPIENT',
        modalProps: {
          onCreated: (roomId: string) => {
            history.push(`/messages/${roomId}`);
          },
        },
      }),
    );
  }, [dispatch, history]);

  return (
  <div className='dm-room dm-room--empty'>
    <div className='dm-room__placeholder'>
      <div className='dm-room__placeholder__icon'>
        <Icon id='message-circle' icon={MessagesIcon} />
      </div>

      <h2>
        <FormattedMessage
          id='messages.empty_room.title'
          defaultMessage='Start a conversation'
        />
      </h2>

      <p>
        <FormattedMessage
          id='messages.empty_room.body'
          defaultMessage='Pick one from the list, or start a new one.'
        />
      </p>

      <button
        type='button'
        className='dm-room__placeholder__action'
        onClick={handleCompose}
      >
        {intl.formatMessage(messages.compose)}
      </button>
    </div>
  </div>
  );
};

const PinnedMessagesColumn: React.FC<{ columnId: string }> = ({
  columnId,
}) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();

  const handleUnpin = useCallback(() => {
    dispatch(removeColumn(columnId));
  }, [dispatch, columnId]);

  const handleMove = useCallback(
    (direction: number) => {
      dispatch(moveColumn(columnId, direction));
    },
    [dispatch, columnId],
  );

  return (
    <Column label={intl.formatMessage(messages.title)}>
      <div className='dm-deck-list'>
        <RoomList
          headerControls={
            <DeckColumnControls
              pinned
              onPin={handleUnpin}
              onMove={handleMove}
            />
          }
        />
      </div>
    </Column>
  );
};

const Messages: React.FC<{ columnId?: string; multiColumn?: boolean }> = ({
  columnId,
  multiColumn,
}) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const { signedIn } = useIdentity();
  const roomMatch = useRouteMatch('/messages/:roomId');
  const pinned = Boolean(columnId);
  const hasPinnedList = useAppSelector((state) =>
    selectHasPinnedColumn(state, 'MESSAGES'),
  );

  const active = Boolean(dmChatEnabled) && signedIn && !pinned;
  useMessagesLayout(active, Boolean(roomMatch));
  useSwipeDrawerScreen(!multiColumn && !pinned && !roomMatch);

  useEffect(() => {
    if (!active) return undefined;

    const disconnect = dispatch(connectDmChatStream()) as unknown as () => void;

    return () => {
      disconnect();
    };
  }, [dispatch, active]);

  const handlePin = useCallback(() => {
    dispatch(addColumn('MESSAGES', {}));
  }, [dispatch]);

  if (!dmChatEnabled) return pinned ? null : <Redirect to='/conversations' />;

  if (!signedIn) return <NotSignedInIndicator />;

  if (columnId) return <PinnedMessagesColumn columnId={columnId} />;

  const threadOnly = Boolean(multiColumn) && hasPinnedList;

  const shell = (
    <div
      className={classNames('dm-shell', {
        'dm-shell--room-open': Boolean(roomMatch),
        'dm-shell--thread-only': threadOnly,
      })}
    >
      {!threadOnly && (
        <div className='dm-shell__list'>
          <RoomList
            headerControls={
              multiColumn ? (
                <DeckColumnControls pinned={false} onPin={handlePin} />
              ) : undefined
            }
          />
        </div>
      )}

      <div className='dm-shell__thread'>
        <Switch>
          <Route path='/messages/:roomId' component={Room} />
          <Route component={NoRoomSelected} />
        </Switch>
      </div>

      <Helmet>
        <title>{intl.formatMessage(messages.title)}</title>
        <meta name='robots' content='noindex' />
      </Helmet>
    </div>
  );

  if (multiColumn) {
    return (
      <div
        className={classNames('column dm-deck-column', {
          'dm-deck-column--thread-only': threadOnly,
        })}
        role='region'
        aria-label={intl.formatMessage(messages.title)}
      >
        {shell}
      </div>
    );
  }

  return shell;
};

// eslint-disable-next-line import/no-default-export
export default Messages;
