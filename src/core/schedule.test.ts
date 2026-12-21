import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, buildCustomPreset } from './custom';
import { GRADUAL_45_V5, GRADUAL_RAMP_V5, QUICK_DEMO_45_V5, SUDDEN_45_V5, type PresetConfig } from './presets';
import { generateSchedule, rotationForPerturbedReach, type TrialSpec } from './schedule';

const SEEDS = [1, 2, 3, 42, 1234, 987654321, 0xdeadbeef];
const STEP = 45 / (GRADUAL_RAMP_V5.standard - 1); // 39 equal steps take ramp reach 1 (0°) to reach 40 (45°)

const phaseOf = (schedule: TrialSpec[], phase: TrialSpec['phase']) => schedule.filter((t) => t.phase === phase);
const perturbed = (schedule: TrialSpec[]) => schedule.filter((t) => t.phase === 'adaptation' && !t.isCatch);
const catches = (schedule: TrialSpec[]) => schedule.filter((t) => t.isCatch);

const EXTENDED_GRADUAL = buildCustomPreset({ ...DEFAULT_SETTINGS, schedule: 'gradual', tier: 'extended' });
const QUICK_GRADUAL = buildCustomPreset({ ...DEFAULT_SETTINGS, schedule: 'gradual', tier: 'quick' });

// Every protocol the app can run today: the two standard versions, the Quick Demo, and the Extended length.
const STRUCTURES: Array<{ preset: PresetConfig; phases: [number, number, number]; catchSlots: number[]; catchTrials: number[] }> = [
  { preset: SUDDEN_45_V5, phases: [16, 48, 16], catchSlots: [43, 47], catchTrials: [59, 63] },
  { preset: GRADUAL_45_V5, phases: [16, 48, 16], catchSlots: [43, 47], catchTrials: [59, 63] },
  { preset: QUICK_DEMO_45_V5, phases: [8, 24, 8], catchSlots: [21, 23], catchTrials: [29, 31] },
  { preset: EXTENDED_GRADUAL, phases: [16, 80, 24], catchSlots: [66, 72, 78], catchTrials: [82, 88, 94] },
];

describe.each(STRUCTURES)('$preset.id', ({ preset, phases: [b, a, ae], catchSlots, catchTrials }) => {
  const schedule = generateSchedule(preset, 42);

  it('runs baseline, perturbation and aftereffect in order, numbered without gaps, with the catch trials in their slots', () => {
    expect(schedule.map((t) => t.phase)).toEqual([...Array(b).fill('baseline'), ...Array(a).fill('adaptation'), ...Array(ae).fill('aftereffect')]);
    schedule.forEach((t, i) => {
      expect(t.index).toBe(i);
      expect(t.trialNumber).toBe(i + 1);
    });
    expect(phaseOf(schedule, 'adaptation').map((t) => t.slotInPhase)).toEqual(Array.from({ length: a }, (_, i) => i + 1));
    expect(catches(schedule).map((t) => t.slotInPhase)).toEqual(catchSlots);
    expect(catches(schedule).map((t) => t.trialNumber)).toEqual(catchTrials);
    expect(perturbed(schedule).map((t) => t.perturbedReachNumber)).toEqual(Array.from({ length: a - catchSlots.length }, (_, i) => i + 1));
  });

  it('shows the cursor on every reach but the catch trials, which hide it with the rotation off', () => {
    for (const t of schedule) {
      if (t.isCatch) {
        expect([t.feedback, t.rotationDeg, t.perturbedReachNumber]).toEqual(['hidden', 0, null]);
      } else {
        expect(t.feedback).toBe('visible');
        if (t.phase !== 'adaptation') expect(t.rotationDeg).toBe(0);
      }
    }
    // Every catch probe comes after the rotation has reached full size, so it never reveals a ramp.
    const firstCatch = catches(schedule)[0].index;
    expect(schedule.slice(firstCatch).filter((t) => t.phase === 'adaptation' && !t.isCatch).every((t) => t.rotationDeg === 45)).toBe(true);
    // The last perturbation reach is at full rotation; the first aftereffect reach is not.
    expect(schedule[b + a - 1].rotationDeg).toBe(45);
    expect(schedule[b + a].rotationDeg).toBe(0);
  });

  it('presents every direction equally often in each phase, for any seed', () => {
    for (const seed of SEEDS) {
      const s = generateSchedule(preset, seed);
      for (const [phase, n] of [['baseline', b], ['adaptation', a], ['aftereffect', ae]] as const) {
        const counts = new Map<number, number>();
        for (const t of phaseOf(s, phase)) counts.set(t.targetAngleDeg, (counts.get(t.targetAngleDeg) ?? 0) + 1);
        expect([...counts.keys()].sort((x, y) => x - y)).toEqual([0, 45, 90, 135, 180, 225, 270, 315]);
        expect([...counts.values()].every((c) => c === n / 8)).toBe(true);
      }
      for (const t of s) expect(t.targetAngleDeg).toBe(preset.structure.targetAnglesDeg[t.targetIndex]);
    }
  });

  it('never presents the same direction twice in a row, across phase boundaries too', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = generateSchedule(preset, seed);
      for (let i = 1; i < s.length; i++) expect(s[i].targetIndex).not.toBe(s[i - 1].targetIndex);
    }
  });
});

describe('sudden rotation', () => {
  const schedule = generateSchedule(SUDDEN_45_V5, 7);

  it('applies +45° on every non-catch perturbation reach, from the very first, and returns to it after each catch trial', () => {
    expect(perturbed(schedule).every((t) => t.rotationDeg === 45)).toBe(true);
    expect(schedule[16].rotationDeg).toBe(45);
    for (const c of catches(schedule)) {
      expect(schedule[c.index - 1].rotationDeg).toBe(45);
      expect(schedule[c.index + 1].rotationDeg).toBe(45);
    }
  });
});

describe('gradual rotation: ramp and hold', () => {
  it.each([
    ['standard', GRADUAL_45_V5, GRADUAL_RAMP_V5.standard],
    ['quick', QUICK_GRADUAL, GRADUAL_RAMP_V5.quick],
    ['extended', EXTENDED_GRADUAL, GRADUAL_RAMP_V5.extended],
  ])('%s: starts at exactly 0°, rises in equal steps to exactly 45° on the last ramp reach, then holds 45°', (_, preset, ramp) => {
    const angles = perturbed(generateSchedule(preset, 7)).map((t) => t.rotationDeg);
    expect(angles[0]).toBe(0);
    expect(angles[ramp - 1]).toBe(45);
    for (let n = 1; n < ramp; n++) expect(angles[n] - angles[n - 1]).toBeCloseTo(45 / (ramp - 1), 10);
    expect(angles.slice(ramp).every((x) => x === 45)).toBe(true);
  });

  it('the standard ramp adds about 1.15° per reach and holds 45° for the last 6 rotated reaches', () => {
    const angles = perturbed(generateSchedule(GRADUAL_45_V5, 7)).map((t) => t.rotationDeg);
    expect(STEP).toBeCloseTo(1.1538, 4);
    expect(angles).toHaveLength(46);
    expect(angles.slice(40)).toEqual(Array(6).fill(45));
  });
});

describe('gradual ramp: catch trials do not advance the ramp counter', () => {
  // Hypothetical preset with catch trials INSIDE the ramp, to prove the rule in
  // general (the shipped catch slots fall after the ramp).
  const withCatchesInRamp: PresetConfig = {
    ...GRADUAL_45_V5,
    id: 'test-gradual-catch-in-ramp-v5',
    structure: { ...GRADUAL_45_V5.structure, adaptation: { ...GRADUAL_45_V5.structure.adaptation, catchSlots: [3, 6] } },
  };
  const schedule = generateSchedule(withCatchesInRamp, 11);
  const adaptation = phaseOf(schedule, 'adaptation');

  it('the non-catch reaches follow the identical ramp regardless of where catches fall', () => {
    const reference = perturbed(generateSchedule(GRADUAL_45_V5, 11)).map((t) => t.rotationDeg);
    expect(perturbed(schedule).map((t) => t.rotationDeg)).toEqual(reference.slice(0, perturbed(schedule).length));
  });

  it('the reach after a catch continues one step above the reach before it, and the counter skips nothing', () => {
    expect(adaptation.slice(0, 7).map((t) => t.perturbedReachNumber)).toEqual([1, 2, null, 3, 4, null, 5]);
    expect(adaptation.slice(0, 7).map((t) => Number(t.rotationDeg.toFixed(6)))).toEqual(
      [0, STEP, 0, 2 * STEP, 3 * STEP, 0, 4 * STEP].map((x) => Number(x.toFixed(6))),
    );
  });
});

it('a catch trial without catchFeedback keeps the perturbation block’s feedback (the v1–v4 behaviour)', () => {
  const legacyCatch: PresetConfig = {
    ...SUDDEN_45_V5,
    id: 'test-visible-catch-v5',
    structure: { ...SUDDEN_45_V5.structure, adaptation: { trials: 48, feedback: 'visible', catchSlots: [43, 47] } },
  };
  for (const c of catches(generateSchedule(legacyCatch, 3))) expect([c.feedback, c.rotationDeg]).toEqual(['visible', 0]);
});

describe('rotationForPerturbedReach', () => {
  it('sudden is constant', () => {
    for (const n of [1, 2, 10, 46]) expect(rotationForPerturbedReach({ kind: 'sudden', angleDeg: 45 }, n)).toBe(45);
  });

  it('gradual interpolates linearly between the two ends and holds after the ramp', () => {
    const ramp = { kind: 'gradual', startDeg: 0, endDeg: 45, rampReaches: 40 } as const;
    expect(rotationForPerturbedReach(ramp, 1)).toBe(0);
    expect(rotationForPerturbedReach(ramp, 4)).toBeCloseTo(3 * STEP, 10);
    expect(rotationForPerturbedReach(ramp, 40)).toBe(45);
    expect(rotationForPerturbedReach(ramp, 41)).toBe(45);
    expect(rotationForPerturbedReach(ramp, 100)).toBe(45);
  });

  it('a one-reach ramp is the same as sudden', () => {
    expect(rotationForPerturbedReach({ kind: 'gradual', startDeg: 0, endDeg: 45, rampReaches: 1 }, 1)).toBe(45);
  });

  it('rejects non-positive or fractional reach numbers', () => {
    expect(() => rotationForPerturbedReach({ kind: 'sudden', angleDeg: 45 }, 0)).toThrow();
    expect(() => rotationForPerturbedReach({ kind: 'sudden', angleDeg: 45 }, 1.5)).toThrow();
  });
});

describe('reproducibility', () => {
  it('the same preset and seed give the identical schedule; different seeds give different orders', () => {
    expect(generateSchedule(SUDDEN_45_V5, 2024)).toEqual(generateSchedule(SUDDEN_45_V5, 2024));
    const orders = new Set(SEEDS.map((s) => generateSchedule(SUDDEN_45_V5, s).map((t) => t.targetIndex).join(',')));
    expect(orders.size).toBe(SEEDS.length);
  });

  it('sudden and gradual share the same target order for a given seed', () => {
    expect(generateSchedule(SUDDEN_45_V5, 31337).map((t) => t.targetIndex)).toEqual(generateSchedule(GRADUAL_45_V5, 31337).map((t) => t.targetIndex));
  });

  it('the rotation schedule does not depend on the seed', () => {
    expect(generateSchedule(GRADUAL_45_V5, 1).map((t) => t.rotationDeg)).toEqual(generateSchedule(GRADUAL_45_V5, 999).map((t) => t.rotationDeg));
  });
});
