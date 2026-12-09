import { saveSettings } from './registerer';
import { setAlerts } from './setter';

export function changeAlerts(path, value) {
  return dispatch => {
    dispatch(setAlerts(path, value));
    dispatch(saveSettings());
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
