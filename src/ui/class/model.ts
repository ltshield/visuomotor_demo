/**
 * class/model.ts — turns the anonymous sessions of one class into the numbers
 * the class view draws. Pure and DOM-free, so the aggregation is unit-tested
 * (model.test.ts) rather than trusted by eye.
 *
 * POOLING RULE. Sessions are grouped by EXACT preset id and never mixed:
 *   - the standard view shows the two canonical presets side by side;
 *   - any other preset in the class (a custom protocol, the Quick Demo) gets a
 *     view of its own.
 * Different rotation sizes, trial counts or feedback settings change the
 * outcome, so averaging across them would produce a curve that describes
 * nobody. Shares from an earlier protocol generation (an id ending in a -vN
 * below the current one, e.g. the v4 presets) are marked `older` and listed
 * after the current ones, so the default view is always the current version.
 *
 * STATISTICS. Everything here is descriptive: a mean and a sample standard
 * deviation over whoever chose to share. Nothing is tested or compared.
 *
 * Key exports: `buildClassModel`, `chartRows`, `meanSd`, `valueOf`, and their types.
 */

import type { ClassSession, WirePhase, WireTrial } from '../../core/classWire';
import { GRADUAL_45_V5, SUDDEN_45_V5, type ProtocolStructure } from '../../core/presets';

/** Most individual lines drawn per series; the mean and band always use every session. */
export const MAX_LINES_PER_SERIES = 60;

/** A reach's path error (% of the target distance), or null when it has none. */
export function valueOf(t: WireTrial): number | null {
  if (!t.valid) return null;
  const v = t.pe;
  return typeof v === 'number' ? v : null;
}

export interface MeanSd {
  /** Values that went into the mean. */
  n: number;
  mean: number | null;
  /** Sample standard deviation (n − 1); null with fewer than two values. */
  sd: number | null;
}

export function meanSd(values: readonly number[]): MeanSd {
  const n = values.length;
  if (n === 0) return { n: 0, mean: null, sd: null };
  const mean = values.reduce((a, b) => a + b, 0) / n;
  if (n < 2) return { n, mean, sd: null };
  const variance = values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1);
  return { n, mean, sd: Math.sqrt(variance) };
}

/** One group of sessions that ran the same protocol, as one series on the chart. */
export interface ClassSeries {
  /** Stable key, also used to build chart column names. */
  key: string;
  presetId: string;
  /** Short name for the legend and direct label. */
  label: string;
  /** Position in the fixed colour order (0 = first series colour). */
  colorIndex: number;
  sessions: ClassSession[];
  /** One entry per trial (index 0 = trial 1): mean ± SD of the path error across sessions. */
  perTrial: MeanSd[];
  /** Across sessions: each session's mean error over its valid catch trials. */
  catchError: MeanSd;
  /** Across sessions: the error on the first aftereffect reach. */
  firstAftereffect: MeanSd;
  /** Across sessions: each session's mean error over its valid baseline reaches. */
  baseline: MeanSd;
}

export interface ClassBand {
  phase: WirePhase;
  label: string;
  firstTrial: number;
  lastTrial: number;
}

/** A selectable view: a set of series that share one protocol structure and may be drawn together. */
export interface ClassViewModel {
  key: string;
  label: string;
  /** True for the standard sudden-versus-gradual view. */
  standard: boolean;
  /** True for a protocol from before the current version (its id ends in an older -vN). */
  older: boolean;
  /** The protocol generation from the id's -vN suffix; null when the id has none. */
  version: number | null;
  series: ClassSeries[];
  /** Number of trials on the x axis. */
  trialCount: number;
  /** 1-based trial numbers of the catch trials. */
  catchTrials: number[];
  bands: ClassBand[];
  /** Sessions in this view. */
  sessionCount: number;
}

export interface ClassModel {
  /** All sessions returned for the class, across every protocol. */
  total: number;
  /** The standard view first (always present, possibly empty), then one view per other protocol. */
  views: ClassViewModel[];
}

const PHASE_LABELS: Record<WirePhase, string> = {
  // The same numbered names as the student's results page, so students recognise the phases on the projector.
  baseline: '1 · Training (baseline)',
  adaptation: '2 · Perturbation',
  aftereffect: '3 · Aftereffect',
};

const validValues = (session: ClassSession, keep: (t: WireTrial) => boolean): number[] =>
  session.trials
    .filter(keep)
    .map((t) => valueOf(t))
    .filter((v): v is number => v !== null);

const meanOf = (values: number[]): number | null => (values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null);

function buildSeries(
  key: string,
  presetId: string,
  label: string,
  colorIndex: number,
  sessions: ClassSession[],
  trialCount: number,
): ClassSeries {
  const perTrial: MeanSd[] = [];
  for (let i = 0; i < trialCount; i++) {
    const values: number[] = [];
    for (const s of sessions) {
      const t = s.trials.find((x) => x.i === i);
      const v = t ? valueOf(t) : null;
      if (v !== null) values.push(v);
    }
    perTrial.push(meanSd(values));
  }

  // One value per session, so a session with two catch trials does not count twice.
  const perSession = (pick: (s: ClassSession) => number | null) =>
    meanSd(sessions.map(pick).filter((v): v is number => v !== null));

  return {
    key,
    presetId,
    label,
    colorIndex,
    sessions,
    perTrial,
    catchError: perSession((s) => meanOf(validValues(s, (t) => t.catch))),
    firstAftereffect: perSession((s) => {
      const first = s.trials.find((t) => t.phase === 'aftereffect');
      return first ? valueOf(first) : null;
    }),
    baseline: perSession((s) => meanOf(validValues(s, (t) => t.phase === 'baseline'))),
  };
}

/** The layout of a protocol (blocks and catch positions), read from one of its sessions. */
function layoutOf(sessions: ClassSession[]): { trialCount: number; catchTrials: number[]; bands: ClassBand[] } {
  const trialCount = sessions.reduce((max, s) => Math.max(max, ...s.trials.map((t) => t.i + 1)), 0);
  // The longest session is the best witness of the protocol's layout.
  const reference = sessions.slice().sort((a, b) => b.trials.length - a.trials.length)[0];
  if (!reference) return { trialCount: 0, catchTrials: [], bands: [] };
  const bands: ClassBand[] = [];
  for (const phase of ['baseline', 'adaptation', 'aftereffect'] as const) {
    const numbers = reference.trials.filter((t) => t.phase === phase).map((t) => t.i + 1);
    if (numbers.length > 0) {
      bands.push({ phase, label: PHASE_LABELS[phase], firstTrial: Math.min(...numbers), lastTrial: Math.max(...numbers) });
    }
  }
  return { trialCount, catchTrials: reference.trials.filter((t) => t.catch).map((t) => t.i + 1), bands };
}

/** Trial count, catch trials and phase bands of a protocol structure, for drawing a chart before anyone shares. */
function emptyFrame(structure: ProtocolStructure): { trialCount: number; catchTrials: number[]; bands: ClassBand[] } {
  const b = structure.baseline.trials;
  const a = structure.adaptation.trials;
  const trialCount = b + a + structure.aftereffect.trials;
  return {
    trialCount,
    catchTrials: structure.adaptation.catchSlots.map((slot) => b + slot),
    bands: [
      { phase: 'baseline', label: PHASE_LABELS.baseline, firstTrial: 1, lastTrial: b },
      { phase: 'adaptation', label: PHASE_LABELS.adaptation, firstTrial: b + 1, lastTrial: b + a },
      { phase: 'aftereffect', label: PHASE_LABELS.aftereffect, firstTrial: b + a + 1, lastTrial: trialCount },
    ],
  };
}

/** The protocol generation the app runs now; shares from a lower one are marked as older. */
export const CURRENT_PROTOCOL_VERSION = SUDDEN_45_V5.version;

/** The generation in a preset id's `-vN` suffix (`rotation-sudden-45-v4` → 4), or null. */
export function presetVersion(presetId: string): number | null {
  const match = /-v(\d+)$/.exec(presetId);
  return match ? Number(match[1]) : null;
}

/**
 * A readable name for a preset id, for the protocol list and the legend:
 * `rotation-gradual-45-v4` → "Gradual 0°→45°", `rotation-sudden-30-custom-quick-v5`
 * → "Custom: sudden 30°, Quick length". Unrecognised ids are shown as they are.
 */
export function presetName(presetId: string): string {
  const match = /^rotation-(sudden|gradual|quickdemo)-(-?\d+)(-custom((?:-[a-z]+)*))?-v\d+$/.exec(presetId);
  if (!match) return presetId;
  const [, schedule, angle, custom, flags = ''] = match;
  if (custom) {
    const notes = [`${schedule} ${angle}°`];
    for (const flag of flags.split('-').filter(Boolean)) {
      if (flag === 'quick') notes.push('Quick length');
      else if (flag === 'extended') notes.push('Extended length');
      else if (flag === 'aehidden') notes.push('cursor hidden in aftereffect');
      else if (flag === 'nocatch') notes.push('no catch trials');
      else notes.push(flag);
    }
    return `Custom: ${notes.join(', ')}`;
  }
  if (schedule === 'quickdemo') return `Quick Demo (sudden ${angle}°)`;
  return schedule === 'sudden' ? `Sudden ${angle}°` : `Gradual 0°→${angle}°`;
}

/** Group a class's sessions into views. Pure. */
export function buildClassModel(sessions: readonly ClassSession[]): ClassModel {
  const byPreset = new Map<string, ClassSession[]>();
  for (const s of sessions) {
    const list = byPreset.get(s.presetId) ?? [];
    list.push(s);
    byPreset.set(s.presetId, list);
  }

  const sudden = byPreset.get(SUDDEN_45_V5.id) ?? [];
  const gradual = byPreset.get(GRADUAL_45_V5.id) ?? [];
  const standardLayout = layoutOf([...sudden, ...gradual]);
  // With nobody in yet, still draw the standard protocol's frame so the projector shows an empty chart, not nothing.
  const frame = emptyFrame(SUDDEN_45_V5.structure);
  const standardTrials = standardLayout.trialCount || frame.trialCount;
  const standard: ClassViewModel = {
    key: 'standard',
    label: 'Current version: sudden and gradual',
    standard: true,
    older: false,
    version: CURRENT_PROTOCOL_VERSION,
    series: [
      buildSeries('sudden', SUDDEN_45_V5.id, 'Sudden 45°', 0, sudden, standardTrials),
      buildSeries('gradual', GRADUAL_45_V5.id, 'Gradual 0°→45°', 1, gradual, standardTrials),
    ],
    trialCount: standardTrials,
    catchTrials: standardLayout.trialCount > 0 ? standardLayout.catchTrials : frame.catchTrials,
    bands: standardLayout.bands.length > 0 ? standardLayout.bands : frame.bands,
    sessionCount: sudden.length + gradual.length,
  };

  const others: ClassViewModel[] = [...byPreset.entries()]
    .filter(([presetId]) => presetId !== SUDDEN_45_V5.id && presetId !== GRADUAL_45_V5.id)
    .map(([presetId, list]) => {
      const layout = layoutOf(list);
      const version = presetVersion(presetId);
      const older = version !== null && version < CURRENT_PROTOCOL_VERSION;
      const name = presetName(presetId);
      return {
        key: presetId,
        label: older ? `${name}, older version (v${version})` : name,
        standard: false,
        older,
        version,
        // Always the first series colour: there is only one series in such a view.
        series: [buildSeries('only', presetId, name, 0, list, layout.trialCount)],
        trialCount: layout.trialCount,
        catchTrials: layout.catchTrials,
        bands: layout.bands,
        sessionCount: list.length,
      };
    })
    // Current protocols before older ones; newest generation first, then by name.
    .sort((a, b) => Number(a.older) - Number(b.older) || (b.version ?? 0) - (a.version ?? 0) || a.label.localeCompare(b.label));

  return { total: sessions.length, views: [standard, ...others] };
}

/**
 * Rows for the chart, one per trial. Column names:
 *   <series>_mean          the mean
 *   <series>_band          [mean − SD, mean + SD], or null with fewer than two values
 *   <series>_n             how many sessions contributed
 *   <series>_<k>           the k-th individual session's value (first MAX_LINES_PER_SERIES only)
 */
export function chartRows(view: ClassViewModel): Array<Record<string, number | number[] | null>> {
  const rows: Array<Record<string, number | number[] | null>> = [];
  for (let i = 0; i < view.trialCount; i++) {
    const row: Record<string, number | number[] | null> = { trial: i + 1 };
    for (const series of view.series) {
      const stats = series.perTrial[i];
      row[`${series.key}_mean`] = stats.mean;
      row[`${series.key}_n`] = stats.n;
      row[`${series.key}_band`] =
        stats.mean !== null && stats.sd !== null ? [stats.mean - stats.sd, stats.mean + stats.sd] : null;
      series.sessions.slice(0, MAX_LINES_PER_SERIES).forEach((session, k) => {
        const t = session.trials.find((x) => x.i === i);
        row[`${series.key}_${k}`] = t ? valueOf(t) : null;
      });
    }
    rows.push(row);
  }
  return rows;
}

/** Which block a trial number falls in, for tooltips. */
export function bandOfTrial(view: ClassViewModel, trial: number): ClassBand | undefined {
  return view.bands.find((b) => trial >= b.firstTrial && trial <= b.lastTrial);
}
