import { isLeadingPollOption } from '../poll';

const option = (title: string, votes_count: number) => ({ title, votes_count });

describe('isLeadingPollOption', () => {
  it('marks the option with the most votes', () => {
    const a = option('a', 1);
    const b = option('b', 2);
    const c = option('c', 0);
    const options = [a, b, c];

    expect(isLeadingPollOption(options, b)).toBe(true);
    expect(isLeadingPollOption(options, a)).toBe(false);
    expect(isLeadingPollOption(options, c)).toBe(false);
  });

  it('marks every option tied for first', () => {
    const a = option('a', 2);
    const b = option('b', 2);
    const options = [a, b, option('c', 1)];

    expect(isLeadingPollOption(options, a)).toBe(true);
    expect(isLeadingPollOption(options, b)).toBe(true);
  });

  it('has no leader before anyone votes', () => {
    const a = option('a', 0);
    const b = option('b', 0);
    const options = [a, b];

    expect(isLeadingPollOption(options, a)).toBe(false);
    expect(isLeadingPollOption(options, b)).toBe(false);
  });
});
