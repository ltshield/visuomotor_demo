/**
 * The results chart draws exactly what these functions return, so these tests
 * are the check that "the chart faithfully represents the recorded movement":
 * a scripted participant with known aim must come back out of the chart data
 * unchanged. Sessions run the current (v5, 80-reach) protocol.
 */
import { describe, expect, it } from 'vitest';
import { arrivalRadius } from '../../core/presets';
import { finalAttempts, seenPathErrorPct, type SessionRecord } from '../../core/record';
import type { TrialSpec } from '../../core/schedule';
import { scriptedSessionRecord } from '../../core/testUtils';
import { RUNNING_AVERAGE_HALF_WIDTH, deviationFromStraightLine, phaseBands, runningAverage, trialPoints } from './model';

/** Known behaviour: slight baseline bias, strong compensation while rotated, a partial aftereffect. */
const aim = (t: TrialSpec) => (t.phase === 'baseline' ? 3 : t.phase === 'adaptation' ? -35 : -18);

const sudden = scriptedSessionRecord('k7m2', aim);
const gradual = scriptedSessionRecord('p4x9', aim);
const demo = scriptedSessionRecord('demo', aim);
const D = sudden.preset.geometry.targetDistance;

/** A straight path at angle e to the target line, out to the arrival radius R, strays R·sin(e)/2 on average (% of D). */
const R = arrivalRadius(sudden.preset.geometry, sudden.preset.timing);
const expected = (errorDeg: number) => ((R * Math.sin((errorDeg * Math.PI) / 180)) / 2 / D) * 100;

/** Copy of a session in which one trial has been turned into a timeout. */
function withTimeout(session: SessionRecord, trialNumber: number): SessionRecord {
  return {
    ...session,
    trials: session.trials.map((t) =>
      t.trialNumber === trialNumber
        ? {
            ...t,
            outcome: 'timeout' as const,
            valid: false,
            invalidReason: 'timeout',
            crossing: null,
            metrics: { ...t.metrics, valid: false, nullReason: 'timeout' as const, hand: null, cursor: null },
          }
        : t,
    ),
  };
}

describe('phaseBands', () => {
  it('marks the three blocks of the standard protocol with their cursor visibility', () => {
    expect(phaseBands(sudden)).toEqual([
      { phase: 'baseline', label: 'Baseline', note: 'cursor visible', firstTrial: 1, lastTrial: 16 },
      { phase: 'adaptation', label: 'Rotation block', note: 'cursor visible', firstTrial: 17, lastTrial: 64 },
      { phase: 'aftereffect', label: 'Aftereffect block', note: 'cursor visible', firstTrial: 65, lastTrial: 80 },
    ]);
  });

  it('follows the shorter Quick Demo schedule', () => {
    expect(phaseBands(demo).map((b) => [b.firstTrial, b.lastTrial])).toEqual([
      [1, 8],
      [9, 32],
      [33, 40],
    ]);
  });
});

describe('trialPoints', () => {
  const points = trialPoints(sudden);

  it('has one point per scheduled trial, in order', () => {
    expect(points.map((p) => p.trialNumber)).toEqual(Array.from({ length: 80 }, (_, i) => i + 1));
  });

  it('plots the rotation that was actually applied; catch probes have none and a hidden cursor', () => {
    points.forEach((p, i) => {
      expect(p.rotationDeg).toBe(finalAttempts(sudden)[i].appliedRotationDeg);
      expect(p.isCatch).toBe(sudden.schedule[i].isCatch);
    });
    expect(points.filter((p) => p.isCatch).map((p) => [p.trialNumber, p.rotationDeg, p.cursorShown])).toEqual([
      [59, 0, false],
      [63, 0, false],
    ]);
  });

  it('shows the gradual ramp: 0°, then about 1.15° more per reach, 45° on the 40th rotated reach', () => {
    const rotated = trialPoints(gradual).filter((p) => p.phase === 'adaptation' && !p.isCatch);
    expect(rotated[0].rotationDeg).toBe(0);
    expect(rotated[1].rotationDeg).toBeCloseTo(45 / 39, 12);
    expect(rotated[39].rotationDeg).toBe(45);
    expect(rotated.slice(40).every((p) => p.rotationDeg === 45)).toBe(true);
  });

  it('leaves a gap for an invalid trial instead of a made-up value', () => {
    expect(trialPoints(withTimeout(sudden, 5))[4]).toMatchObject({ trialNumber: 5, valid: false, pathErrorPct: null });
  });
});

describe('path error: the displayed cursor’s deviation from a straight line', () => {
  const points = trialPoints(sudden);

  it('uses the displayed cursor on rotated reaches: the hand aimed −35°, the cursor went +10° off', () => {
    const rotated = points.findIndex((p) => p.rotationDeg === 45);
    expect(points[rotated].pathErrorPct).toBeCloseTo(expected(10), 4);
  });

  it('with no rotation the displayed cursor follows the hand (training, aftereffect)', () => {
    expect(points.find((p) => p.phase === 'baseline')!.pathErrorPct).toBeCloseTo(expected(3), 4);
    expect(points.find((p) => p.phase === 'aftereffect')!.pathErrorPct).toBeCloseTo(expected(-18), 4);
  });

  it('on a catch probe (cursor hidden, rotation off) it is where the cursor would have gone', () => {
    expect(points.find((p) => p.isCatch)!.pathErrorPct).toBeCloseTo(expected(-35), 4);
  });

  it('has no value for a hidden reach that was somehow rotated', () => {
    const probe = finalAttempts(sudden).find((t) => t.isCatch)!;
    expect(seenPathErrorPct({ ...probe, appliedRotationDeg: 45 }, D)).toBeNull();
  });

  it('is plotted as measured: no baseline is subtracted', () => {
    const series = deviationFromStraightLine(points);
    expect(series.values).toEqual(points.map((p) => p.pathErrorPct));
    expect(series.average).toEqual(runningAverage(points, series.values));
  });
});

describe('runningAverage (the trend line on the student chart)', () => {
  // Standard protocol: trials 1–16 training, 17–64 perturbation (probes at 59 and 63), 65–80 aftereffect.
  const points = trialPoints(sudden);
  /** Value = trial number, so every expected average is easy to work out by hand. */
  const byTrial = points.map((p) => p.trialNumber);

  it('averages the 5 reaches centred on each reach', () => {
    expect(RUNNING_AVERAGE_HALF_WIDTH).toBe(2);
    const avg = runningAverage(points, byTrial);
    expect(avg[4]).toBeCloseTo((3 + 4 + 5 + 6 + 7) / 5, 10); // trial 5
    expect(avg[29]).toBeCloseTo((28 + 29 + 30 + 31 + 32) / 5, 10); // trial 30
  });

  it('never reaches into the next phase: windows are cut at the phase edges', () => {
    const avg = runningAverage(points, byTrial);
    expect(avg[15]).toBeCloseTo((14 + 15 + 16) / 3, 10); // trial 16, the last training reach
    expect(avg[16]).toBeCloseTo((17 + 18 + 19) / 3, 10); // trial 17, the first rotated reach
    expect(avg[64]).toBeCloseTo((65 + 66 + 67) / 3, 10); // trial 65, the first aftereffect reach
  });

  it('leaves catch trials out of every window, but still gives the trend at their position', () => {
    const values = byTrial.map((v, i) => (points[i].isCatch ? -1000 : v));
    const avg = runningAverage(points, values);
    expect(avg[57]).toBeCloseTo((56 + 57 + 58 + 60) / 4, 10); // trial 58: trial 59 (a probe) is skipped
    expect(avg[58]).toBeCloseTo((57 + 58 + 60 + 61) / 4, 10); // AT trial 59, from its neighbours
    expect(avg.every((a) => a === null || a > 0)).toBe(true); // the probe value never gets in
  });

  it('skips reaches without a value, and gives nothing with fewer than two values in the window', () => {
    const values = byTrial.map((v, i) => (points[i].phase === 'baseline' && i > 0 ? null : v));
    const avg = runningAverage(points, values);
    expect(avg[0]).toBeNull(); // only trial 1 itself has a value
    expect(avg[3]).toBeNull();
    expect(avg[17]).toBeCloseTo((17 + 18 + 19 + 20) / 4, 10); // trial 18 is unaffected
  });
});
