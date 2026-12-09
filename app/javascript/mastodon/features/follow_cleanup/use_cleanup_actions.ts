import { useCallback } from 'react';

import { useIntl } from 'react-intl';

import { showAlert, showAlertForError } from 'mastodon/actions/alerts';
import { openModal } from 'mastodon/actions/modal';
import type { FollowCleanupOperation } from 'mastodon/api_types/follow_cleanup';
import { useAppDispatch } from 'mastodon/store';

import type { CleanupOutcome } from './logic';
import { DANGEROUS_OPERATIONS, summarizeOutcome } from './logic';
import {
  actionMessages,
  confirmMessages,
  confirmTitleMessages,
  doneMessages,
  messages,
} from './messages';

const useReportOutcome = () => {
  const intl = useIntl();
  const dispatch = useAppDispatch();

  return useCallback(
    (outcome: CleanupOutcome) => {
      const summary = summarizeOutcome(outcome);
      const done = doneMessages[outcome.operation];

      switch (summary.kind) {
        case 'done':
          dispatch(
            showAlert({ message: done, values: { count: summary.succeeded } }),
          );
          return;
        case 'partial':
          dispatch(
            showAlert({
              title: intl.formatMessage(done, { count: summary.succeeded }),
              message: messages.failed,
              values: { count: summary.failed },
            }),
          );
          return;
        case 'failed':
          dispatch(
            outcome.error
              ? showAlertForError(outcome.error)
              : showAlert({
                  message: messages.failed,
                  values: { count: summary.failed },
                }),
          );
          return;
        case 'nothing':
          dispatch(showAlert({ message: messages.nothing }));
          return;
      }
    },
    [dispatch, intl],
  );
};

export const useCleanupActions = ({
  apply,
  onFinished,
}: {
  apply: (
    operation: FollowCleanupOperation,
    ids: readonly string[],
  ) => Promise<CleanupOutcome>;
  onFinished: (outcome: CleanupOutcome) => void;
}) => {
  const intl = useIntl();
  const dispatch = useAppDispatch();
  const report = useReportOutcome();

  return useCallback(
    (operation: FollowCleanupOperation, ids: readonly string[]) => {
      if (ids.length === 0) return;

      const run = () => {
        void apply(operation, ids).then((outcome) => {
          report(outcome);
          onFinished(outcome);
          return outcome;
        });
      };

      dispatch(
        openModal({
          modalType: 'CONFIRM',
          modalProps: {
            title: intl.formatMessage(confirmTitleMessages[operation], {
              count: ids.length,
            }),
            message: intl.formatMessage(confirmMessages[operation]),
            confirm: intl.formatMessage(actionMessages[operation]),
            dangerous: DANGEROUS_OPERATIONS.has(operation),
            onConfirm: run,
          },
        }),
      );
    },
    [apply, dispatch, intl, onFinished, report],
  );
};
