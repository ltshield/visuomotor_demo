/**
 * Class view aggregation: grouping by protocol (never pooled), the per-trial
 * mean and SD, the per-student summaries, and the chart's columns.
 */
import { describe, expect, it } from 'vitest';
import type { ClassSession, WirePhase, WireTrial } from '../../core/classWire';
import { GRADUAL_45_V5, QUICK_DEMO_45_V5, SUDDEN_45_V5 } from '../../core/presets';
import { MAX_LINES_PER_SERIES, bandOfTrial, buildClassModel, chartRows, meanSd, presetName, presetVersion, valueOf } from './model';
import { buildClassSubmission } from '../../core/classShare';
import { scriptedSessionRecord } from '../../core/testUtils';

/** The standard layout: 8 baseline, 24 rotated (catch at trials 20 and 28), 8 aftereffect. */
const PHASE_OF = (i: number): WirePhase => (i < 8 ? 'baseline' : i < 32 ? 'adaptation' : 'aftereffect');
const IS_CATCH = (i: number) => i === 19 || i === 27;

/**
 * A 40-reach session whose path error on reach i is value(i) (null = not
 * analysed). Its initial direction is always twice that, so tests can tell that
 * every number comes from the path error.
 */
function session(presetId: string, value: (i: number) => number | null, trialCount = 40): ClassSession {
  const trials: WireTrial[] = Array.from({ length: trialCount }, (_, i) => {
    const v = value(i);
    return {
      i,
      phase: PHASE_OF(i),
      catch: IS_CATCH(i),
      rot: PHASE_OF(i) === 'adaptation' && !IS_CATCH(i) ? 45 : 0,
      err: v === null ? null : v * 2,
      pe: v,
      valid: v !== null,
    };
  });
  return { presetId, rotationDeg: 45, trialTier: 'standard', consciousAdjustment: null, trials };
}

const constant = (v: number) => () => v;

describe('meanSd', () => {
  it('handles no values, one value and several (sample SD)', () => {
    expect(meanSd([])).toEqual({ n: 0, mean: null, sd: null });
    expect(meanSd([4])).toEqual({ n: 1, mean: 4, sd: null });
    const s = meanSd([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(s.n).toBe(8);
    expect(s.mean).toBe(5);
    expect(s.sd).toBeCloseTo(Math.sqrt(32 / 7), 10);
  });
});

describe('buildClassModel', () => {
  it('draws the standard 80-reach frame even before anyone has shared', () => {
    const model = buildClassModel([]);
    expect(model.total).toBe(0);
    expect(model.views).toHaveLength(1);
    const [view] = model.views;
    expect(view.standard).toBe(true);
    expect(view.trialCount).toBe(80);
    expect(view.catchTrials).toEqual([59, 63]);
    expect(view.bands.map((b) => [b.phase, b.firstTrial, b.lastTrial])).toEqual([
      ['baseline', 1, 16],
      ['adaptation', 17, 64],
      ['aftereffect', 65, 80],
    ]);
    expect(view.series.map((s) => s.label)).toEqual(['Sudden 45°', 'Gradual 0°→45°']);
    expect(view.series.every((s) => s.perTrial.every((p) => p.mean === null))).toBe(true);
  });

  it('keeps sudden and gradual in separate series, and gives any other protocol its own view', () => {
    const model = buildClassModel([
      session(SUDDEN_45_V5.id, constant(-10)),
      session(GRADUAL_45_V5.id, constant(-20)),
      session(SUDDEN_45_V5.id, constant(-30)),
      session('rotation-sudden-30-custom-v5', constant(-99)),
    ]);
    expect(model.total).toBe(4);
    const [standard, custom] = model.views;
    expect(standard.sessionCount).toBe(3);
    const [sudden, gradual] = standard.series;
    expect(sudden.sessions).toHaveLength(2);
    expect(gradual.sessions).toHaveLength(1);
    // Never pooled: the custom protocol's −99 appears in no standard mean.
    expect(sudden.perTrial[0].mean).toBe(-20);
    expect(gradual.perTrial[0].mean).toBe(-20);
    expect(custom.standard).toBe(false);
    expect(custom.key).toBe('rotation-sudden-30-custom-v5');
    expect(custom.series).toHaveLength(1);
    expect(custom.series[0].perTrial[5].mean).toBe(-99);
  });

  it('averages each reach across students, leaving out reaches that could not be analysed', () => {
    const model = buildClassModel([
      session(SUDDEN_45_V5.id, (i) => (i === 3 ? null : 2)),
      session(SUDDEN_45_V5.id, constant(6)),
      session(SUDDEN_45_V5.id, constant(10)),
    ]);
    const sudden = model.views[0].series[0];
    expect(sudden.perTrial[0]).toEqual({ n: 3, mean: 6, sd: 4 });
    expect(sudden.perTrial[3]).toEqual({ n: 2, mean: 8, sd: Math.sqrt(8) });
  });

  it('summarises each student once: baseline mean, catch-trial mean and first aftereffect reach', () => {
    // Student A: baseline 0, catch trials −30 and −10 (mean −20), first aftereffect −12.
    const a = session(SUDDEN_45_V5.id, (i) => (i < 8 ? 0 : i === 19 ? -30 : i === 27 ? -10 : i === 32 ? -12 : -40));
    // Student B: baseline 4, one catch trial not analysed (only −6 counts), first aftereffect not analysed.
    const b = session(SUDDEN_45_V5.id, (i) => (i < 8 ? 4 : i === 19 ? null : i === 27 ? -6 : i === 32 ? null : -40));
    const sudden = buildClassModel([a, b]).views[0].series[0];
    expect(sudden.baseline).toEqual({ n: 2, mean: 2, sd: Math.sqrt(8) });
    expect(sudden.catchError.n).toBe(2);
    expect(sudden.catchError.mean).toBe(-13);
    expect(sudden.firstAftereffect).toEqual({ n: 1, mean: -12, sd: null });
  });

  it('marks shares from an older protocol generation and lists them after the current ones', () => {
    const model = buildClassModel([
      session('rotation-sudden-45-v4', constant(1)),
      session('rotation-sudden-30-custom-quick-aehidden-v5', constant(2)),
      session('rotation-gradual-45-v4', constant(3)),
      session('rotation-sudden-45-v3', constant(4)),
      session(SUDDEN_45_V5.id, constant(5)),
    ]);
    expect(model.views.map((v) => [v.label, v.older, v.version])).toEqual([
      ['Current version: sudden and gradual', false, 5],
      ['Custom: sudden 30°, Quick length, cursor hidden in aftereffect', false, 5],
      ['Gradual 0°→45°, older version (v4)', true, 4],
      ['Sudden 45°, older version (v4)', true, 4],
      ['Sudden 45°, older version (v3)', true, 3],
    ]);
    // Never pooled with the current version, whatever the label.
    expect(model.views[0].sessionCount).toBe(1);
    expect(model.views[3].series[0].label).toBe('Sudden 45°');
  });

  it('names preset ids readably and leaves unknown ones as they are', () => {
    expect(presetName('rotation-gradual-45-v4')).toBe('Gradual 0°→45°');
    expect(presetName(QUICK_DEMO_45_V5.id)).toBe('Quick Demo (sudden 45°)');
    expect(presetName('rotation-gradual-30-custom-extended-nocatch-v5')).toBe('Custom: gradual 30°, Extended length, no catch trials');
    expect(presetName('something-else')).toBe('something-else');
    expect(presetVersion('rotation-sudden-45-v4')).toBe(4);
    expect(presetVersion('something-else')).toBeNull();
  });

  it('reads the layout of another protocol from its own sessions', () => {
    const quick = session(QUICK_DEMO_45_V5.id, constant(1), 16);
    const view = buildClassModel([quick]).views[1];
    expect(view.trialCount).toBe(16);
    expect(view.bands.map((b) => b.phase)).toEqual(['baseline', 'adaptation']);
  });
});

describe('the measure shown: path error, everywhere', () => {
  it('uses the path error for the means, the summaries and the lines', () => {
    const view = buildClassModel([session(SUDDEN_45_V5.id, (i) => (i === 19 ? -10 : i === 32 ? -6 : 1))]).views[0];
    expect(view.series[0].perTrial[0].mean).toBe(1);
    expect(view.series[0].firstAftereffect.mean).toBe(-6);
    expect(view.series[0].baseline.mean).toBe(1);
    expect(chartRows(view)[0].sudden_0).toBe(1);
  });

  it('treats a reach with no path error as missing, even when its direction is known', () => {
    const s = session(GRADUAL_45_V5.id, constant(4));
    s.trials[2] = { ...s.trials[2], pe: null };
    expect(valueOf(s.trials[2])).toBeNull();
    expect(buildClassModel([s]).views[0].series[1].perTrial[2].n).toBe(0);
    expect(valueOf({ ...s.trials[3], valid: false })).toBeNull();
  });
});
describe('chartRows', () => {
  it('has one row per reach with mean, ±1 SD band, n and one column per student', () => {
    const view = buildClassModel([session(SUDDEN_45_V5.id, constant(-10)), session(SUDDEN_45_V5.id, constant(-20))]).views[0];
    const rows = chartRows(view);
    expect(rows).toHaveLength(40);
    const first = rows[0];
    expect(first.trial).toBe(1);
    expect(first.sudden_mean).toBe(-15);
    expect(first.sudden_n).toBe(2);
    const band = first.sudden_band as number[];
    expect(band[0]).toBeCloseTo(-15 - Math.sqrt(50), 10);
    expect(band[1]).toBeCloseTo(-15 + Math.sqrt(50), 10);
    expect(first.sudden_0).toBe(-10);
    expect(first.sudden_1).toBe(-20);
    // An empty series has no band and no mean.
    expect(first.gradual_mean).toBeNull();
    expect(first.gradual_band).toBeNull();
  });

  it('gives no band with a single student, and gaps where a reach was not analysed', () => {
    const view = buildClassModel([session(GRADUAL_45_V5.id, (i) => (i === 4 ? null : 3))]).views[0];
    const rows = chartRows(view);
    expect(rows[0].gradual_band).toBeNull();
    expect(rows[4].gradual_0).toBeNull();
    expect(rows[4].gradual_mean).toBeNull();
  });

  it('draws at most MAX_LINES_PER_SERIES individual lines, while the mean uses everyone', () => {
    const many = Array.from({ length: MAX_LINES_PER_SERIES + 5 }, (_, k) => session(SUDDEN_45_V5.id, constant(k)));
    const view = buildClassModel(many).views[0];
    const row = chartRows(view)[0];
    expect(row[`sudden_${MAX_LINES_PER_SERIES - 1}`]).toBe(MAX_LINES_PER_SERIES - 1);
    expect(row[`sudden_${MAX_LINES_PER_SERIES}`]).toBeUndefined();
    expect(row.sudden_n).toBe(MAX_LINES_PER_SERIES + 5);
    expect(row.sudden_mean).toBe((MAX_LINES_PER_SERIES + 4) / 2);
  });
});

describe('bandOfTrial', () => {
  it('finds the block of a trial number', () => {
    const view = buildClassModel([]).views[0];
    // The empty standard frame: 16 training, 48 perturbation, 16 aftereffect.
    expect(bandOfTrial(view, 1)?.phase).toBe('baseline');
    expect(bandOfTrial(view, 20)?.phase).toBe('adaptation');
    expect(bandOfTrial(view, 80)?.phase).toBe('aftereffect');
    expect(bandOfTrial(view, 81)).toBeUndefined();
  });
});

describe('a real 80-reach v5 share', () => {
  // Built the way the browser builds it, from a scripted session of the standard sudden version.
  const sub = buildClassSubmission({ ...scriptedSessionRecord('k7m2', () => 0), sessionId: '6f1c2a9e-3b7d-4c10-9a55-0e2f8d7b6a41' }, 'NEURO451', new Date('2026-12-01T12:00:00Z'));
  const share: ClassSession = { presetId: sub.presetId, rotationDeg: sub.rotationDeg, trialTier: sub.trialTier, consciousAdjustment: null, trials: sub.trials };
  const view = buildClassModel([share]).views[0];

  it('lands in the current-version view, laid out as the protocol runs: 1–16, 17–64, 65–80, probes at 59 and 63', () => {
    expect(view.standard).toBe(true);
    expect(view.sessionCount).toBe(1);
    expect(view.trialCount).toBe(80);
    expect(view.catchTrials).toEqual([59, 63]);
    expect(view.bands.map((b) => [b.phase, b.firstTrial, b.lastTrial])).toEqual([['baseline', 1, 16], ['adaptation', 17, 64], ['aftereffect', 65, 80]]);
  });

  it('plots every reach, and summarises the probes and the first aftereffect reach from that student', () => {
    const sudden = view.series[0];
    expect(sudden.perTrial).toHaveLength(80);
    expect(sudden.perTrial.every((m) => m.n === 1)).toBe(true);
    expect(sudden.catchError.n).toBe(1);
    expect(sudden.firstAftereffect.mean).toBeCloseTo(sub.trials[64].pe!, 9);
  });
});
