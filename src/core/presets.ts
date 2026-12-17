/**
 * presets.ts — the versioned experimental presets. This file IS the protocol
 * configuration: every trial count, angle, radius and timing value lives here.
 *
 * VERSIONING RULE: a preset id such as `rotation-sudden-45-v4` is a promise.
 * Once it has been released, never edit its values in place — copy it, change
 * the copy, and give it a new id (`...-v5`). `presets.test.ts` contains a
 * frozen snapshot that fails if a released preset is altered.
 *
 * VERSIONS (full history in docs/PRESETS.md)
 *   v5 (current)  80 reaches (40 / 120 for other lengths); cursor shown in
 *                 training and aftereffect; catch trials are no-feedback probes
 *                 at full rotation; the gradual ramp spans 40 reaches.
 *   v4 (retired)  40 reaches; cursor hidden in training and aftereffect; ramp
 *                 over 8 reaches. Kept because shared class data uses its ids.
 *   v1–v3         earlier trial rules; removed (every data file carries its
 *                 own copy of the preset it was recorded with).
 *
 * The two canonical presets share ONE structure, geometry, timing and set of
 * analysis criteria (`STANDARD_*` below) and differ only in `perturbation`.
 *
 * Key exports: `PresetConfig` and related types, `SUDDEN_45_V5`,
 * `GRADUAL_45_V5`, `QUICK_DEMO_45_V5`, the v5 structures, `CANONICAL_PRESETS`, `ALL_PRESETS`,
 * `RETIRED_PRESETS`, `getPresetById`, `otherCanonicalPreset`,
 * `targetHoldMsOf`, `arrivalRadius`, `isTooSlow`, `validatePreset`.
 */

/** Whether the cursor is drawn during the OUTWARD reach. It is always drawn between reaches. */
export type FeedbackMode = 'visible' | 'hidden';

export type PhaseName = 'baseline' | 'adaptation' | 'aftereffect';

export interface TaskGeometry {
  /** Distance from the start position to every target centre (wu). */
  targetDistance: number;
  /**
   * Radius of each target (wu). With a target hold (v2) the visible cursor's
   * centre must be inside this circle for the reach to register, and it sets
   * the arrival radius (see `arrivalRadius`). In v1 it was purely visual.
   */
  targetRadius: number;
  /** The cursor centre must be within this distance of the start to count as "centred" (wu). */
  startRadius: number;
  /** Drawn radius of the cursor dot (wu). */
  cursorRadius: number;
  /** Half-width of the square workspace. Between reaches the cursor cannot leave it. */
  boundsHalfExtent: number;
  /** Workspace units of virtual hand movement per CSS pixel of reported mouse movement. */
  inputGain: number;
}

export interface TaskTiming {
  /** How long the cursor must stay inside the start circle before a target appears (ms). */
  holdMs: number;
  /**
   * How long the cursor — or, on hidden-cursor reaches, the unseen hand — must
   * stay in the target zone for the reach to register (ms). Leaving the zone
   * restarts the count. Absent or 0 means no hold: the reach registers the
   * instant the hand arrives (the retired v1 rule).
   */
  targetHoldMs?: number;
  /**
   * Speed instruction (v3): a reach whose movement, from onset to arrival,
   * takes longer than this is flagged `tooSlow` in the data (up to v4 a
   * "Too slow" note was also shown; from v5 nothing is shown). The reach still counts. Absent = no speed
   * instruction (v1, v2).
   */
  maxMovementMs?: number;
  /**
   * Pin at the centre (v4): once the cursor is in the start circle it is held
   * on the exact centre, and `holdMs` only counts while the mouse stays still,
   * meaning it has moved less than this many wu in total (net) since the
   * count began. More movement restarts the count. Absent = the v3 rule: the
   * cursor moves freely and must stay inside the start circle for `holdMs`.
   */
  centerStillWu?: number;
  /** Time allowed from target onset for the reach to register (ms). */
  reachTimeoutMs: number;
  /** Pause after each reach, during which a registered target pulses and the cursor stays put (ms). */
  feedbackHoldMs: number;
}

export interface MovementCriteria {
  /** Movement onset = hand first reaches this fraction of the target distance. */
  onsetFraction: number;
  /** Initial direction is measured where the path first reaches this fraction of the target distance. */
  initialDirectionFraction: number;
  /** Trials with fewer recorded outward-reach samples than this are treated as degenerate (no metrics). */
  minReachSamples: number;
}

export interface PhaseSpec {
  /** Number of trials; must be a multiple of the number of targets so directions stay balanced. */
  trials: number;
  feedback: FeedbackMode;
}

export interface ProtocolStructure {
  /** Target directions in degrees CCW from +x (screen right). */
  targetAnglesDeg: number[];
  baseline: PhaseSpec;
  /**
   * `catchSlots` are 1-indexed positions *within the adaptation phase* that are
   * zero-rotation "catch" (null) trials. They occupy ordinary slots of the
   * balanced target schedule; they are not extra trials.
   */
  adaptation: PhaseSpec & {
    catchSlots: number[];
    /**
     * How the cursor is shown on catch trials. 'visible' (v1–v4, the default
     * when absent): drawn, without the rotation. 'hidden' (v5): a NO-FEEDBACK
     * PROBE: the cursor is hidden for that one reach, so the reach still shows
     * where the hand is aiming but nothing on screen reveals the rotation.
     */
    catchFeedback?: FeedbackMode;
  };
  aftereffect: PhaseSpec;
}

/**
 * How the cursor rotation evolves over the NON-CATCH adaptation reaches.
 * Angles are degrees, positive = cursor rotated counterclockwise from the hand.
 */
export type PerturbationSchedule =
  | { kind: 'sudden'; angleDeg: number }
  | {
      kind: 'gradual';
      startDeg: number;
      endDeg: number;
      /**
       * Number of non-catch reaches spanned by the ramp, INCLUDING both ends:
       * reach 1 applies `startDeg`, reach `rampReaches` applies `endDeg`, and
       * the steps between are equal. Later reaches hold `endDeg`.
       */
      rampReaches: number;
    };

/**
 * canonical — one of the two standard conditions; only these are pooled in class comparisons.
 * demo      — the shipped Quick Demo.
 * custom    — built from instructor settings (core/custom.ts); never pooled with canonical data.
 */
export type PresetKind = 'canonical' | 'demo' | 'custom';

export interface PresetConfig {
  id: string;
  version: number;
  kind: PresetKind;
  /** Shown only after the task (debrief) and on the instructor page. */
  label: string;
  description: string;
  structure: ProtocolStructure;
  perturbation: PerturbationSchedule;
  geometry: TaskGeometry;
  timing: TaskTiming;
  criteria: MovementCriteria;
}

// ---------------------------------------------------------------------------
// Shared building blocks for the standard 40-trial protocol
// ---------------------------------------------------------------------------

export const STANDARD_GEOMETRY: TaskGeometry = {
  targetDistance: 240,
  targetRadius: 18,
  startRadius: 14,
  cursorRadius: 6,
  boundsHalfExtent: 282, // targetDistance + targetRadius + 24 wu of margin
  inputGain: 1,
};

/**
 * The trial rules (unchanged since v4):
 *   - a reach registers after 400 ms in the target zone (`targetHoldMs`, from v2);
 *   - a movement (onset → arrival) longer than 500 ms is flagged too slow
 *     (`maxMovementMs`, from v3; 500 ms is an unhurried flick with a mouse);
 *   - between reaches the cursor is pinned to the centre, and the next target
 *     appears once the mouse has moved less than 3 wu in total for `holdMs`
 *     (`centerStillWu`, from v4: a resting hand's tremor mostly cancels out);
 *   - 6 s to register a reach, then a 300 ms confirmation pulse.
 */
export const STANDARD_TIMING: TaskTiming = {
  holdMs: 400,
  targetHoldMs: 400,
  reachTimeoutMs: 6000,
  feedbackHoldMs: 300,
  maxMovementMs: 500,
  centerStillWu: 3,
};
export const STANDARD_CRITERIA: MovementCriteria = {
  onsetFraction: 0.05,
  initialDirectionFraction: 0.25,
  minReachSamples: 4,
};

/** v1–v4: 8 baseline + 24 adaptation slots (2 of them catch trials) + 8 aftereffect = 40 reaches. */
export const STANDARD_STRUCTURE: ProtocolStructure = {
  targetAnglesDeg: [0, 45, 90, 135, 180, 225, 270, 315],
  baseline: { trials: 8, feedback: 'hidden' },
  adaptation: { trials: 24, feedback: 'visible', catchSlots: [12, 20] },
  aftereffect: { trials: 8, feedback: 'hidden' },
};

/** v1–v4 Quick Demo: 4 + 8 (1 catch) + 4 = 16 reaches. Four targets, so a four-reach block still presents every direction once. */
export const QUICK_STRUCTURE: ProtocolStructure = {
  targetAnglesDeg: [0, 90, 180, 270],
  baseline: { trials: 4, feedback: 'hidden' },
  adaptation: { trials: 8, feedback: 'visible', catchSlots: [6] },
  aftereffect: { trials: 4, feedback: 'hidden' },
};

// ---------------------------------------------------------------------------
// v5 structures: 40 / 80 / 120 reaches, cursor shown in training and
// aftereffect, catch trials as no-feedback probes at full rotation
// ---------------------------------------------------------------------------

const EIGHT_TARGETS = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Quick, 40 reaches: 8 training + 24 perturbation + 8 aftereffect. The probes
 * (slots 21 and 23) come after a 20-reach gradual ramp has reached full size.
 */
export const QUICK_STRUCTURE_V5: ProtocolStructure = {
  targetAnglesDeg: EIGHT_TARGETS,
  baseline: { trials: 8, feedback: 'visible' },
  adaptation: { trials: 24, feedback: 'visible', catchSlots: [21, 23], catchFeedback: 'hidden' },
  aftereffect: { trials: 8, feedback: 'visible' },
};

/**
 * Standard, 80 reaches: 16 training + 48 perturbation + 16 aftereffect. The
 * probes (slots 43 and 47) come after the 40-reach gradual ramp.
 */
export const STANDARD_STRUCTURE_V5: ProtocolStructure = {
  targetAnglesDeg: EIGHT_TARGETS,
  baseline: { trials: 16, feedback: 'visible' },
  adaptation: { trials: 48, feedback: 'visible', catchSlots: [43, 47], catchFeedback: 'hidden' },
  aftereffect: { trials: 16, feedback: 'visible' },
};

/**
 * Extended, 120 reaches: 16 training + 80 perturbation + 24 aftereffect. The
 * probes (slots 66, 72 and 78) come after the 60-reach gradual ramp.
 */
export const EXTENDED_STRUCTURE_V5: ProtocolStructure = {
  targetAnglesDeg: EIGHT_TARGETS,
  baseline: { trials: 16, feedback: 'visible' },
  adaptation: { trials: 80, feedback: 'visible', catchSlots: [66, 72, 78], catchFeedback: 'hidden' },
  aftereffect: { trials: 24, feedback: 'visible' },
};

/** Reaches over which the v5 gradual rotation ramps from 0° to full size, per length. */
export const GRADUAL_RAMP_V5 = { quick: 20, standard: 40, extended: 60 } as const;

// ---------------------------------------------------------------------------
// Canonical presets (v5) — what the app runs
// ---------------------------------------------------------------------------

export const SUDDEN_45_V5: PresetConfig = {
  id: 'rotation-sudden-45-v5',
  version: 5,
  kind: 'canonical',
  label: 'Sudden 45° rotation',
  description:
    'The cursor is rotated +45° (counterclockwise) on every perturbation reach, starting abruptly on the first one. 80 reaches; the cursor is shown in training and aftereffect; two no-feedback catch probes near the end of the perturbation.',
  structure: STANDARD_STRUCTURE_V5,
  perturbation: { kind: 'sudden', angleDeg: 45 },
  geometry: STANDARD_GEOMETRY,
  timing: STANDARD_TIMING,
  criteria: STANDARD_CRITERIA,
};

export const GRADUAL_45_V5: PresetConfig = {
  id: 'rotation-gradual-45-v5',
  version: 5,
  kind: 'canonical',
  label: 'Gradual 0°→45° rotation',
  description:
    'The cursor rotation ramps linearly from 0° to +45° across the first 40 perturbation reaches (39 equal steps of about 1.15°), then holds +45° for the remaining 6. 80 reaches; the cursor is shown in training and aftereffect; two no-feedback catch probes after the ramp.',
  structure: STANDARD_STRUCTURE_V5,
  perturbation: { kind: 'gradual', startDeg: 0, endDeg: 45, rampReaches: GRADUAL_RAMP_V5.standard },
  geometry: STANDARD_GEOMETRY,
  timing: STANDARD_TIMING,
  criteria: STANDARD_CRITERIA,
};

/** The Quick Demo link (`?c=demo`): the 40-reach Quick length with a sudden rotation. */
export const QUICK_DEMO_45_V5: PresetConfig = {
  id: 'rotation-quickdemo-45-v5',
  version: 5,
  kind: 'demo',
  label: 'Quick Demo (sudden 45° rotation, 40 reaches)',
  description:
    'A shorter introduction: 8 training, 24 perturbation (two no-feedback catch probes) and 8 aftereffect reaches, with a sudden +45° rotation. Not pooled with the standard 80-reach versions.',
  structure: QUICK_STRUCTURE_V5,
  perturbation: { kind: 'sudden', angleDeg: 45 },
  geometry: STANDARD_GEOMETRY,
  timing: STANDARD_TIMING,
  criteria: STANDARD_CRITERIA,
};

/** The two presets a first-time visitor is randomly assigned between. Order is fixed. */
export const CANONICAL_PRESETS: readonly PresetConfig[] = [SUDDEN_45_V5, GRADUAL_45_V5];

/** Every preset reachable through a fixed link code. Custom presets are built on demand (core/custom.ts). */
export const ALL_PRESETS: readonly PresetConfig[] = [SUDDEN_45_V5, GRADUAL_45_V5, QUICK_DEMO_45_V5];

// ---------------------------------------------------------------------------
// Retired presets (v4) — never run or assigned; kept because shared class data uses their ids
// ---------------------------------------------------------------------------

export const SUDDEN_45_V4: PresetConfig = {
  id: 'rotation-sudden-45-v4',
  version: 4,
  kind: 'canonical',
  label: 'Sudden 45° rotation (v4, retired)',
  description:
    'Retired. The cursor is rotated +45° (counterclockwise) on every non-catch adaptation reach, starting abruptly on the first one. 40 reaches, cursor hidden in training and aftereffect.',
  structure: STANDARD_STRUCTURE,
  perturbation: { kind: 'sudden', angleDeg: 45 },
  geometry: STANDARD_GEOMETRY,
  timing: STANDARD_TIMING,
  criteria: STANDARD_CRITERIA,
};

export const GRADUAL_45_V4: PresetConfig = {
  id: 'rotation-gradual-45-v4',
  version: 4,
  kind: 'canonical',
  label: 'Gradual 0°→45° rotation (v4, retired)',
  description:
    'Retired. The cursor rotation ramps linearly from 0° to +45° across the first 8 non-catch adaptation reaches (7 equal steps of 45°/7 ≈ 6.43°), then holds +45° for the remaining 14.',
  structure: STANDARD_STRUCTURE,
  // Reach 1 = 0° and reach 8 = 45° exactly, so there are 7 steps of 45/7 ≈ 6.43°.
  // (A step of 45/8 = 5.625° would only reach 39.375° by reach 8.)
  perturbation: { kind: 'gradual', startDeg: 0, endDeg: 45, rampReaches: 8 },
  geometry: STANDARD_GEOMETRY,
  timing: STANDARD_TIMING,
  criteria: STANDARD_CRITERIA,
};

/** Retired v4 demo: 4 baseline + 8 adaptation slots (1 catch) + 4 aftereffect = 16 reaches to four targets. */
export const QUICK_DEMO_45_V4: PresetConfig = {
  id: 'rotation-quickdemo-45-v4',
  version: 4,
  kind: 'demo',
  label: 'Quick Demo (v4, retired)',
  description:
    'Retired. A shortened introduction: 4 baseline, 8 adaptation (one catch trial) and 4 aftereffect reaches to four targets, with a sudden +45° rotation. Too short to compare with the standard protocols.',
  structure: QUICK_STRUCTURE,
  perturbation: { kind: 'sudden', angleDeg: 45 },
  geometry: STANDARD_GEOMETRY,
  timing: STANDARD_TIMING,
  criteria: STANDARD_CRITERIA,
};

/**
 * Presets that were released and then superseded. Their ids are never reused
 * and the app never assigns them; they stay here so that data files recorded
 * with them can be read against the definition they were made with.
 */
export const RETIRED_PRESETS: readonly PresetConfig[] = [SUDDEN_45_V4, GRADUAL_45_V4, QUICK_DEMO_45_V4];

// ---------------------------------------------------------------------------
// Lookups and derived values
// ---------------------------------------------------------------------------

/** A runnable preset by id. Retired presets are deliberately not found. */
export function getPresetById(id: string): PresetConfig | undefined {
  return ALL_PRESETS.find((p) => p.id === id);
}

/** For "Try the other condition": the canonical preset that is not `id` (undefined for demos and custom presets). */
export function otherCanonicalPreset(id: string): PresetConfig | undefined {
  if (!CANONICAL_PRESETS.some((p) => p.id === id)) return undefined;
  return CANONICAL_PRESETS.find((p) => p.id !== id);
}

export function totalTrials(structure: ProtocolStructure): number {
  return structure.baseline.trials + structure.adaptation.trials + structure.aftereffect.trials;
}

/** Number of adaptation reaches that actually carry the perturbation. */
export function perturbedReachCount(structure: ProtocolStructure): number {
  return structure.adaptation.trials - structure.adaptation.catchSlots.length;
}

/** The target hold a preset asks for, in ms (0 when it has none). */
export function targetHoldMsOf(timing: TaskTiming): number {
  return Math.max(0, timing.targetHoldMs ?? 0);
}

/**
 * ARRIVAL RADIUS — how far from the start the hand must travel for the outward
 * reach to count as having arrived. Every reach metric (endpoint direction,
 * path length, movement time) is measured up to the FIRST crossing of this
 * radius, never to the end of the hold.
 *
 *   with a target hold   targetDistance − targetRadius: the NEAR EDGE of the
 *                        target. A cursor resting anywhere inside the target
 *                        circle has necessarily travelled at least this far,
 *                        so every registered reach has an arrival point. (The
 *                        target's centre would not do: someone who stops on a
 *                        target falls short of its centre about half the time.)
 *   without one (v1)     targetDistance itself, exactly as originally defined.
 */
export function arrivalRadius(geometry: TaskGeometry, timing: TaskTiming): number {
  return targetHoldMsOf(timing) > 0 ? geometry.targetDistance - geometry.targetRadius : geometry.targetDistance;
}

/**
 * Whether a reach's movement (onset → arrival, ms) broke the speed
 * instruction. Null when the preset gives no speed instruction or the
 * movement time is unknown (the hand never arrived).
 */
export function isTooSlow(timing: TaskTiming, movementDurationMs: number | null): boolean | null {
  if (timing.maxMovementMs === undefined || movementDurationMs === null) return null;
  return movementDurationMs > timing.maxMovementMs;
}

/**
 * Throws a descriptive error if a preset cannot produce a balanced, internally
 * consistent schedule. Run by the tests for every shipped preset and by
 * `generateSchedule`, so a bad edit fails loudly rather than skewing data.
 */
export function validatePreset(preset: PresetConfig): void {
  const { structure, perturbation, geometry, timing, criteria } = preset;
  const fail = (msg: string): never => {
    throw new Error(`Invalid preset "${preset.id}": ${msg}`);
  };

  const n = structure.targetAnglesDeg.length;
  if (n < 2) fail('needs at least two targets');
  if (new Set(structure.targetAnglesDeg).size !== n) fail('target angles must be unique');

  for (const phase of ['baseline', 'adaptation', 'aftereffect'] as const) {
    const trials = structure[phase].trials;
    if (!Number.isInteger(trials) || trials <= 0) fail(`${phase}.trials must be a positive integer`);
    // Balance: every direction appears equally often within each phase.
    if (trials % n !== 0) fail(`${phase}.trials (${trials}) must be a multiple of the target count (${n})`);
  }

  const slots = structure.adaptation.catchSlots;
  if (new Set(slots).size !== slots.length) fail('catch slots must be unique');
  for (const s of slots) {
    if (!Number.isInteger(s) || s < 1 || s > structure.adaptation.trials) {
      fail(`catch slot ${s} is outside 1..${structure.adaptation.trials}`);
    }
  }

  if (perturbation.kind === 'gradual') {
    if (!Number.isInteger(perturbation.rampReaches) || perturbation.rampReaches < 1) {
      fail('rampReaches must be a positive integer');
    }
    if (perturbation.rampReaches > perturbedReachCount(structure)) {
      fail('the ramp is longer than the number of perturbed reaches');
    }
  }

  if (geometry.targetDistance <= 0 || geometry.startRadius <= 0) fail('distances must be positive');
  if (!(geometry.targetRadius > 0 && geometry.targetRadius < geometry.targetDistance)) {
    fail('targetRadius must be positive and smaller than the target distance');
  }
  if (geometry.boundsHalfExtent < geometry.targetDistance) fail('workspace bounds are smaller than the target distance');
  if (geometry.inputGain <= 0) fail('inputGain must be positive');

  if (timing.holdMs < 0 || timing.reachTimeoutMs <= 0 || timing.feedbackHoldMs < 0) fail('timing values out of range');
  if (timing.maxMovementMs !== undefined && !(timing.maxMovementMs > 0 && timing.maxMovementMs < timing.reachTimeoutMs)) {
    fail('maxMovementMs must be positive and shorter than reachTimeoutMs');
  }
  if (timing.centerStillWu !== undefined && !(timing.centerStillWu > 0)) fail('centerStillWu must be positive');
  const targetHoldMs = timing.targetHoldMs ?? 0;
  if (!(targetHoldMs >= 0)) fail('targetHoldMs must not be negative');
  if (targetHoldMs >= timing.reachTimeoutMs) fail('targetHoldMs must be shorter than reachTimeoutMs');

  if (!(criteria.onsetFraction > 0 && criteria.onsetFraction < criteria.initialDirectionFraction)) {
    fail('onsetFraction must be positive and smaller than initialDirectionFraction');
  }
  if (!(criteria.initialDirectionFraction < 1)) fail('initialDirectionFraction must be below 1');
  // The point where initial direction is read must lie on the way to the arrival point.
  if (!(criteria.initialDirectionFraction * geometry.targetDistance < arrivalRadius(geometry, timing))) {
    fail('initialDirectionFraction must fall inside the arrival radius');
  }
}
