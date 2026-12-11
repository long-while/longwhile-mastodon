import { Map as ImmutableMap } from 'immutable';

import { importStatuses } from '../../actions/importer';
import { me } from '../../initial_state';
import statuses from '../statuses';

vi.mock('../../initial_state', () => ({ me: '1' }));

const reply = { id: '20', account: me, in_reply_to_id: '10', content: '' };

describe('statuses reducer — replied marker', () => {
  it('marks a loaded parent as replied', () => {
    const state = statuses(
      ImmutableMap({ 10: ImmutableMap({ id: '10', account: '2' }) }),
      importStatuses([reply]),
    );

    expect(state.getIn(['10', 'replied'])).toBe(true);
  });

  it('never creates a stub for a parent that is not loaded', () => {
    const state = statuses(ImmutableMap(), importStatuses([reply]));

    expect(state.has('10')).toBe(false);
  });
});

describe('statuses reducer — fetch failure', () => {
  const requested = () => statuses(ImmutableMap(), { type: 'STATUS_FETCH_REQUEST', id: '10' });
  const failWith = (state, status) => statuses(state, {
    type: 'STATUS_FETCH_FAIL',
    id: '10',
    error: status ? { response: { status } } : new Error('Network Error'),
  });

  it.each([404, 410])('drops the stub when the post is gone (%i)', (code) => {
    expect(failWith(requested(), code).has('10')).toBe(false);
  });

  it.each([undefined, 403, 500, 503])('drops the empty stub but is not treated as a loaded post (%s)', (code) => {
    expect(failWith(requested(), code).has('10')).toBe(false);
  });

  it('keeps an already loaded post when a forced refetch fails for a non-404 reason', () => {
    const loaded = ImmutableMap({ 10: ImmutableMap({ id: '10', account: '2', isLoading: true }) });
    const state = failWith(loaded, 500);

    expect(state.getIn(['10', 'account'])).toBe('2');
    expect(state.getIn(['10', 'isLoading'])).toBe(false);
  });

  it('removes an already loaded post when the refetch says it is gone', () => {
    const loaded = ImmutableMap({ 10: ImmutableMap({ id: '10', account: '2', isLoading: true }) });

    expect(failWith(loaded, 404).has('10')).toBe(false);
  });
});
