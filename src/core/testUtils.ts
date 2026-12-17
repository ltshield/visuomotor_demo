/**
 * testUtils.ts — a scripted "participant" for driving the TrialEngine in tests.
 *
 * `EngineDriver` feeds the engine evenly spaced mouse samples and frame ticks
 * on a simulated clock, so tests can express a trial in a few readable lines
 * (`driver.center(); driver.reach(45); driver.settle();`). It is test support
 * only and is never imported by application code.
 *
 * A scripted trial has the same two parts as a real one:
 *   reach   a straight outward movement of the HAND in a chosen direction. This
 *           is what the metrics describe (initial direction, arrival point).
 *   settle  if that did not leave the visible cursor on the target, steer it
 *           there and hold still until the reach registers.
 *
 * Key exports: `EngineDriver`, `runScriptedSession`, `taskResultFrom`,
 * `scriptedSessionRecord`, `scriptedV4SessionRecord`.
 */

import { rotate, targetPosition, unitFromAngleDeg, type Vec2 } from './geometry';
import { TrialEngine, type EngineConfig, type EngineTrial } from './engine';
import { assignPreset } from './assignment';
import { GRADUAL_45_V4, QUICK_DEMO_45_V4, SUDDEN_45_V4, type PresetConfig } from './presets';
import { buildSessionRecord, type SessionRecord } from './record';
import { generateSchedule, type TrialSpec } from './schedule';
import { createSessionPlan, type SessionPlan, type TaskResult } from './session';

const FRAME_MS = 16;

export interface ReachOptions {
  /** How far the hand travels on the outward movement (default: 4% beyond the target distance, still inside the target). */
  distance?: number;
  /** Duration of the outward movement in ms (default 300). */
  durationMs?: number;
  /** Interval between mouse samples in ms (default 4, i.e. 250 Hz). */
  sampleMs?: number;
}

export class EngineDriver<T extends EngineTrial = EngineTrial> {
  /** Simulated monotonic clock (ms). */
  t: number;
  /** Where the driver has moved the hand since the last go cue (the engine anchors the hand at the origin there). */
  private hand: Vec2 = { x: 0, y: 0 };

  /**
   * @param trials the same list the engine was given; needed only by `settle()`,
   *               which must know where the current target is.
   */
  constructor(
    readonly engine: TrialEngine<T>,
    readonly config: EngineConfig,
    startTimeMs = 0,
    readonly trials: readonly T[] = [],
  ) {
    this.t = startTimeMs;
  }

  get phase() {
    return this.engine.getView().phase;
  }

  /** Let time pass with the mouse still, ticking once per frame. */
  wait(ms: number): void {
    const end = this.t + ms;
    while (this.t < end) {
      this.t = Math.min(end, this.t + FRAME_MS);
      this.engine.tick(this.t);
    }
  }

  /**
   * Move the mouse by (dx, dy) in total, spread evenly over `durationMs`.
   * Stops early as soon as `stopWhen` returns true.
   */
  move(dx: number, dy: number, durationMs: number, sampleMs = 4, stopWhen?: () => boolean): void {
    const steps = Math.max(1, Math.round(durationMs / sampleMs));
    for (let i = 0; i < steps; i++) {
      this.t += durationMs / steps;
      this.engine.handleMove(dx / steps, dy / steps, this.t);
      this.hand = { x: this.hand.x + dx / steps, y: this.hand.y + dy / steps };
      this.engine.tick(this.t);
      if (stopWhen?.()) return;
    }
  }

  /** Bring the cursor to the start position (if it is not there already) and hold until the target appears. */
  center(): void {
    const { cursor } = this.engine.getView();
    // After a reach the cursor has already jumped home, and a real mouse sends
    // no events while it is still, so only move when there is somewhere to go.
    if (Math.hypot(cursor.x, cursor.y) > 1e-9) this.move(-cursor.x, -cursor.y, 200);
    let guard = 0;
    while (this.phase !== 'reach') {
      this.wait(FRAME_MS);
      if (++guard > 2000) throw new Error(`go cue never arrived (phase: ${this.phase})`);
    }
    this.hand = { x: 0, y: 0 }; // the engine anchored the hand at the go cue
  }

  /** A straight outward movement of the HAND along `handAngleDeg` (CCW from +x). */
  reach(handAngleDeg: number, options: ReachOptions = {}): void {
    const distance = options.distance ?? this.config.geometry.targetDistance * 1.04;
    const u = unitFromAngleDeg(handAngleDeg);
    this.move(
      u.x * distance,
      u.y * distance,
      options.durationMs ?? 300,
      options.sampleMs ?? 4,
      () => this.phase !== 'reach',
    );
  }

  /**
   * Finish a reach the way a participant would: if the cursor is visible and
   * not on the target, steer it there; then keep still until the reach
   * registers (or times out). With the cursor hidden there is nothing to steer
   * by, so this only holds still — which is all a hidden reach needs.
   */
  settle(): void {
    const view = this.engine.getView();
    if (view.phase !== 'reach') return;
    const trial = this.trials[view.trialsCompleted];
    if (trial && view.cursorVisible) {
      const g = this.config.geometry;
      const target = targetPosition(trial.targetAngleDeg, g.targetDistance);
      const offTarget = Math.hypot(view.cursor.x - target.x, view.cursor.y - target.y) > g.targetRadius;
      if (offTarget) {
        // The hand position that puts the cursor on the target's centre is the
        // target position turned back through the rotation.
        const goal = rotate(target, -trial.rotationDeg);
        this.move(goal.x - this.hand.x, goal.y - this.hand.y, 120, 4, () => this.phase !== 'reach');
      }
    }
    let guard = 0;
    while (this.phase === 'reach') {
      this.wait(FRAME_MS);
      if (++guard > 2000) throw new Error('the reach never registered or timed out');
    }
  }

  /** Wait until the post-reach pause is over. */
  finishFeedback(): void {
    let guard = 0;
    while (this.phase === 'feedback') {
      this.wait(FRAME_MS);
      if (++guard > 2000) throw new Error('feedback phase never ended');
    }
  }

  /** One whole trial: centre, hold, reach along `handAngleDeg`, settle on the target, sit out the pause. */
  trial(handAngleDeg: number, options: ReachOptions = {}): void {
    this.center();
    this.reach(handAngleDeg, options);
    this.settle();
    this.finishFeedback();
  }
}

/** Wrap a finished engine's output in a `TaskResult`, with placeholder environment details. */
export function taskResultFrom(engine: TrialEngine<TrialSpec>, startedMs: number, endedMs: number): TaskResult {
  return {
    records: engine.getRecords(),
    interruptions: engine.getInterruptions(),
    practice: { included: true, reachesCompleted: 6, attempts: 6 },
    timing: {
      taskStartedMs: startedMs - 30000,
      practiceEndedMs: startedMs - 5000,
      experimentStartedMs: startedMs,
      experimentEndedMs: endedMs,
    },
    environment: {
      userAgent: 'test-agent',
      language: 'en-US',
      viewport: { width: 1366, height: 700 },
      screen: { width: 1920, height: 1080 },
      devicePixelRatio: 1,
      displayScale: 1,
      moveEventSource: 'pointermove',
      moveEvents: 100,
      moveSamples: 400,
      frameIntervalMs: 16.7,
    },
  };
}

/**
 * A complete SessionRecord produced by a scripted participant.
 * @param linkCode     'k7m2' (sudden), 'p4x9' (gradual) or 'demo'
 * @param aimOffsetDeg hand direction relative to the target on each trial
 */
export function scriptedSessionRecord(
  linkCode: string,
  aimOffsetDeg: (trial: TrialSpec) => number,
  seed = 77,
): SessionRecord {
  const plan = createSessionPlan({
    assignment: assignPreset(linkCode, () => 0),
    seed,
    sessionId: 'scripted-session',
    previousPresetIds: [],
    now: new Date('2026-11-14T15:30:00.000Z'),
  });
  const { engine, driver } = runScriptedSession(plan.preset, plan.schedule, aimOffsetDeg);
  return buildSessionRecord(plan, taskResultFrom(engine, 1000, driver.t), null);
}

/**
 * The same, but run under the retired 40-reach v4 protocol that the link code
 * used to select (k7m2 sudden, p4x9 gradual, demo the 16-reach demo). The
 * results logic is driven by the preset, not by a fixed layout, so many tests
 * keep checking it against this well-known fixture: catch trials at 20 and 28,
 * a hidden-cursor baseline and aftereffect, a ramp over 8 reaches.
 */
export function scriptedV4SessionRecord(
  linkCode: V4LinkCode,
  aimOffsetDeg: (trial: TrialSpec) => number,
  seed = 77,
): SessionRecord {
  const plan = v4PlanFor(linkCode, seed, 'scripted-session');
  const { engine, driver } = runScriptedSession(plan.preset, plan.schedule, aimOffsetDeg);
  return buildSessionRecord(plan, taskResultFrom(engine, 1000, driver.t), null);
}

export type V4LinkCode = 'k7m2' | 'p4x9' | 'demo';

/** A session plan for the retired v4 preset a link code used to select (see `scriptedV4SessionRecord`). */
export function v4PlanFor(linkCode: V4LinkCode, seed = 77, sessionId = 'test-session'): SessionPlan {
  const preset = { k7m2: SUDDEN_45_V4, p4x9: GRADUAL_45_V4, demo: QUICK_DEMO_45_V4 }[linkCode];
  return {
    sessionId,
    preset,
    assignment: { ...assignPreset(linkCode, () => 0), presetId: preset.id },
    seed,
    schedule: generateSchedule(preset, seed),
    runNumber: 1,
    previousPresetIds: [],
    createdAtIso: '2026-11-14T15:30:00.000Z',
  };
}

export function engineConfigFor(preset: PresetConfig, repeatOnTimeout = false): EngineConfig {
  return { geometry: preset.geometry, timing: preset.timing, criteria: preset.criteria, repeatOnTimeout };
}

/**
 * Runs a complete session with a participant whose hand sets off, on each
 * trial, along `targetAngle + aimOffsetDeg(trial)` and then settles on the
 * target. Returns the engine and driver so tests can inspect records.
 */
export function runScriptedSession(
  preset: PresetConfig,
  schedule: readonly TrialSpec[],
  aimOffsetDeg: (trial: TrialSpec) => number,
  options: ReachOptions = {},
): { engine: TrialEngine<TrialSpec>; driver: EngineDriver<TrialSpec> } {
  const config = engineConfigFor(preset);
  const engine = new TrialEngine<TrialSpec>(schedule, config, { startTimeMs: 1000, initialCursor: { x: 40, y: -30 } });
  const driver = new EngineDriver(engine, config, 1000, schedule);
  for (const trial of schedule) {
    driver.trial(trial.targetAngleDeg + aimOffsetDeg(trial), options);
  }
  return { engine, driver };
}
