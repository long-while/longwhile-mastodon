import { defineMessages } from 'react-intl';

import { showAlert } from '../alerts';

import { saveSettings } from './registerer';
import { setAlerts } from './setter';

const messages = defineMessages({
  saveFailed: {
    id: 'push_notifications.save_failed',
    defaultMessage: "Couldn't save the push notification settings. Please try again.",
  },
});

export function changeAlerts(path, value) {
  return (dispatch, getState) => {
    const previous = getState().getIn(['push_notifications', ...path]);

    dispatch(setAlerts(path, value));

    return Promise.resolve().then(() => dispatch(saveSettings())).catch((error) => {
      console.warn(error);
      dispatch(setAlerts(path, previous));
      dispatch(showAlert({ message: messages.saveFailed }));
    });
  };
}

export {
  CLEAR_SUBSCRIPTION,
  SET_BROWSER_SUPPORT,
  SET_SUBSCRIPTION,
  SET_ALERTS,
  SET_PUSH_ERROR,
} from './setter';
export { register, classifyPushError } from './registerer';
