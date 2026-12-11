import { planKeyboardStep } from '../keyboard_motion';

describe('planKeyboardStep', () => {
  const open = { height: 860, gap: 38 };
  const typing = { height: 520, gap: 10 };

  it('keeps the box tall while the keyboard rises and moves only the bar', () => {
    expect(planKeyboardStep(open, 0, typing)).toEqual({
      kind: 'shrink',
      from: 0,
      to: -312,
    });
  });

  it('grows the box at once when the keyboard falls and lowers the bar from where it was', () => {
    expect(planKeyboardStep(typing, 0, open)).toEqual({
      kind: 'grow',
      from: -312,
    });
  });

  it('restarts from the bar’s current spot when a new value arrives mid-motion', () => {
    expect(planKeyboardStep(open, -200, open)).toEqual({
      kind: 'grow',
      from: -200,
    });
    expect(planKeyboardStep(open, -200, typing)).toEqual({
      kind: 'shrink',
      from: -200,
      to: -312,
    });
  });

  it('does nothing when nothing changed', () => {
    expect(planKeyboardStep(open, 0, open)).toEqual({ kind: 'none' });
  });
});
