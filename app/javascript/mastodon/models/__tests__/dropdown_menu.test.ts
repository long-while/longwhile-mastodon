import { hiddenSeparatorIndexes } from '../dropdown_menu';

const item = { text: 'x', to: '/' };

describe('hiddenSeparatorIndexes', () => {
  it('hides a separator at the start of the menu', () => {
    expect([...hiddenSeparatorIndexes([null, item, item])]).toEqual([0]);
  });

  it('hides a separator at the end of the menu', () => {
    expect([...hiddenSeparatorIndexes([item, null])]).toEqual([1]);
  });

  it('keeps one separator out of a run', () => {
    expect([...hiddenSeparatorIndexes([item, null, null, item])]).toEqual([2]);
  });

  it('keeps separators between items', () => {
    expect(hiddenSeparatorIndexes([item, null, item, null, item]).size).toBe(0);
  });

  it('hides every separator of a menu without items', () => {
    expect([...hiddenSeparatorIndexes([null, null])]).toEqual([0, 1]);
  });
});
