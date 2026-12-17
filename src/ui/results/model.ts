/**
 * results/model.ts — turns a SessionRecord into exactly the numbers the
 * results chart draws. Pure and DOM-free, so "the chart faithfully represents
 * the recorded movement" is checked by unit tests (model.test.ts), not by eye.
 *
 * Every function here uses only the FINAL attempt of each trial, and reads the
 * same metrics that are written to the downloadable files.
 *
 * Key exports: `phaseBands`, `trialPoints`, `deviationFromStraightLine`,
 * `runningAverage`, and their types.
 */

import type { PhaseName } from '../../core/presets';
import { finalAttempts, seenPathErrorPct, type SessionRecord } from '../../core/record';

// ---------------------------------------------------------------------------
// Phase bands (the shaded, labelled blocks behind the chart)
// ---------------------------------------------------------------------------

export interface PhaseBand {
  phase: PhaseName;
  label: string;
  /** What the cursor did during reaches in this block. */
  note: string;
  firstTrial: number;
  lastTrial: number;
}

const PHASE_LABELS: Record<PhaseName, string> = {
  baseline: 'Baseline',
  adaptation: 'Rotation block',
  aftereffect: 'Aftereffect block',
};

export function phaseBands(session: SessionRecord): PhaseBand[] {
  const bands: PhaseBand[] = [];
  for (const phase of ['baseline', 'adaptation', 'aftereffect'] as const) {
    const trials = session.schedule.filter((t) => t.phase === phase);
    if (trials.length === 0) continue;
    bands.push({
      phase,
      label: PHASE_LABELS[phase],
      note: session.preset.structure[phase].feedback === 'hidden' ? 'cursor hidden' : 'cursor visible',
      firstTrial: trials[0].trialNumber,
      lastTrial: trials[trials.length - 1].trialNumber,
    });
  }
  return bands;
}

// ---------------------------------------------------------------------------
// One point per trial
// ---------------------------------------------------------------------------

export interface TrialPoint {
  trialNumber: number;
  phase: PhaseName;
  isCatch: boolean;
  /** Rotation actually applied on the trial (deg, + = counterclockwise). */
  rotationDeg: number;
  cursorShown: boolean;
  valid: boolean;
  /**
   * How far the displayed cursor's path strayed from the straight line to the
   * target, in % of the target distance (see `seenPathErrorPct` in
   * core/record.ts); on a hidden-cursor reach, where the cursor would have gone.
   */
  pathErrorPct: number | null;
}

export function trialPoints(session: SessionRecord): TrialPoint[] {
  const D = session.preset.geometry.targetDistance;
  return finalAttempts(session).map((t) => ({
    trialNumber: t.trialNumber,
    phase: t.phase,
    isCatch: t.isCatch,
    rotationDeg: t.appliedRotationDeg,
    cursorShown: t.cursorVisibleDuringReach,
    valid: t.valid,
    pathErrorPct: seenPathErrorPct(t, D),
  }));
}

// ---------------------------------------------------------------------------
// The chart's series: deviation from a straight line, with a running average
// ---------------------------------------------------------------------------

export interface DeviationSeries {
  /** One value per trial, in trial order (% of D); null = no value. */
  values: Array<number | null>;
  /** The running average of `values` at each trial (see `runningAverage`); null where there is none. */
  average: Array<number | null>;
}

/**
 * Each reach's path error as measured: the displayed cursor's deviation from
 * the straight line to the target (% of D), with no baseline subtracted, so 0
 * is a straight path. The standard way to plot visuomotor adaptation.
 */
export function deviationFromStraightLine(points: readonly TrialPoint[]): DeviationSeries {
  const values = points.map((p) => p.pathErrorPct);
  return { values, average: runningAverage(points, values) };
}

/** Reaches on EACH side of a reach that its running average spans: 2 gives a window of 5 reaches. */
export const RUNNING_AVERAGE_HALF_WIDTH = 2;

/**
 * A centred running average of one value per trial, so a noisy individual
 * curve shows its trend.
 *
 *   - Computed separately within each phase: a window never reaches into the
 *     next phase, which would smear the sudden jump at the start of the
 *     perturbation, or the start of the aftereffect, into a gentle slope.
 *   - Catch trials are left out of every window: they are deliberately
 *     different reaches and would drag the average for several reaches. The
 *     average is still given AT a catch trial's position, from its
 *     neighbours, so the line runs straight past it.
 *   - Windows are cut short at the edges of a phase; a window with fewer than
 *     two values gives null.
 */
export function runningAverage(
  points: readonly TrialPoint[],
  values: ReadonlyArray<number | null>,
  halfWidth = RUNNING_AVERAGE_HALF_WIDTH,
): Array<number | null> {
  return points.map((point, i) => {
    const window: number[] = [];
    for (let j = Math.max(0, i - halfWidth); j <= Math.min(points.length - 1, i + halfWidth); j++) {
      const other = points[j];
      const value = values[j];
      if (other.phase === point.phase && !other.isCatch && value !== null && value !== undefined) window.push(value);
    }
    return window.length >= 2 ? window.reduce((a, b) => a + b, 0) / window.length : null;
  });
}
