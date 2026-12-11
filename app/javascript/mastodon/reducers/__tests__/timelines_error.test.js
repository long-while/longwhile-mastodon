import timelines from '../timelines';

const request = { type: 'TIMELINE_EXPAND_REQUEST', timeline: 'home' };
const fail = { type: 'TIMELINE_EXPAND_FAIL', timeline: 'home', error: new Error('Network Error') };
const success = { type: 'TIMELINE_EXPAND_SUCCESS', timeline: 'home', statuses: [], next: null, partial: false };

describe('timelines reducer — load failure', () => {
  it('marks the timeline as failed and stops loading', () => {
    const state = timelines(timelines(undefined, request), fail);

    expect(state.getIn(['home', 'hasError'])).toBe(true);
    expect(state.getIn(['home', 'isLoading'])).toBe(false);
    expect(state.getIn(['home', 'items']).size).toBe(0);
  });

  it('clears the failure when a retry starts', () => {
    const state = timelines(timelines(timelines(undefined, request), fail), request);

    expect(state.getIn(['home', 'hasError'])).toBe(false);
    expect(state.getIn(['home', 'isLoading'])).toBe(true);
  });

  it('clears the failure when a retry succeeds', () => {
    const failed = timelines(timelines(undefined, request), fail);
    const state = timelines(failed, success);

    expect(state.getIn(['home', 'hasError'])).toBe(false);
  });
});
