/**
 * The unrecorded warm-up: it must always use the normal mapping, introduce a
 * disappearing cursor, and be identical whatever condition follows.
 */
import { describe, expect, it } from 'vitest';
import { PRACTICE_HIDDEN_REACHES, PRACTICE_VISIBLE_REACHES, buildPracticeTrials } from './practice';
import { GRADUAL_45_V5, QUICK_DEMO_45_V5, SUDDEN_45_V5 } from './presets';

describe('practice', () => {
  const targets = SUDDEN_45_V5.structure.targetAnglesDeg;
  const trials = buildPracticeTrials(targets);

  it('is 4 reaches with the cursor visible, then 2 with it hidden, all with the normal mapping (0°)', () => {
    expect([PRACTICE_VISIBLE_REACHES, PRACTICE_HIDDEN_REACHES]).toEqual([4, 2]);
    expect(trials.map((t) => t.feedback)).toEqual(['visible', 'visible', 'visible', 'visible', 'hidden', 'hidden']);
    expect(trials.every((t) => t.rotationDeg === 0)).toBe(true);
  });

  it('spreads the six reaches over six different directions, with each angle matching its target', () => {
    expect(new Set(trials.map((t) => t.targetIndex)).size).toBe(6);
    for (const t of trials) expect(t.targetAngleDeg).toBe(targets[t.targetIndex]);
  });

  it('is the same before every condition, so practice reveals nothing about what follows', () => {
    for (const preset of [GRADUAL_45_V5, QUICK_DEMO_45_V5]) expect(buildPracticeTrials(preset.structure.targetAnglesDeg)).toEqual(trials);
  });

  it('wraps its pattern for a layout with fewer targets', () => {
    const four = buildPracticeTrials([0, 90, 180, 270]);
    expect(four.map((t) => t.targetIndex)).toEqual([0, 3, 2, 1, 0, 3]);
    expect(four.map((t) => t.targetAngleDeg)).toEqual([0, 270, 180, 90, 0, 270]);
  });
});
