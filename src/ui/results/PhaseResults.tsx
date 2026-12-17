/**
 * PhaseResults.tsx — what a student sees by default after the reveal: ONE
 * chart of how far the displayed cursor strayed from a straight line on each
 * reach (the standard way to plot adaptation; no baseline is subtracted), split into
 * the task's three phases, and for each phase what happened, what to look for
 * and why. It is a short learning exercise, so it explains three ideas
 * (baseline, adaptation, aftereffect) and nothing else. The detailed analysis
 * is still available on the results page behind its `detailed` switch.
 *
 * WORDING (as for the old debrief): describe what was done and how to read the
 * chart; never promise that adaptation or an aftereffect occurred. All trial
 * numbers, angles and feedback conditions come from the preset that ran, so
 * custom protocols and the Quick Demo are described correctly too.
 *
 * Key exports: `PhaseResults`, `phaseGuide`, `revealSentence`.
 */

import { useMemo } from 'react';
import { otherCanonicalPreset, type PhaseName, type PresetConfig } from '../../core/presets';
import type { SessionRecord } from '../../core/record';
import { catchTrialNumbers, formatDeg } from '../presetText';
import { ADJUSTMENT_CHOICES, ADJUSTMENT_QUESTION } from '../Reflection';
import { VIZ, diamondPoints } from './chartTheme';
import { deviationFromStraightLine, type PhaseBand, type TrialPoint } from './model';
import { DeviationChart } from './TrialCharts';

/** One phase of the task, as the chart labels it and the card below explains it. */
export interface PhaseGuide {
  phase: PhaseName;
  /** 1, 2, 3: shown on the chart and on the card, so the two can be matched at a glance. */
  number: number;
  title: string;
  /** Second line of the chart's block label. */
  chartNote: string;
  /** "Trials 9–32 · cursor visible · rotated 45°". */
  meta: string;
  happened: string;
  lookFor: string;
  why: string;
  /** Catch trials, explained where they happen (perturbation only); null when there are none. */
  catchNote: string | null;
  /** One line on how the other standard version differs (standard versions only). */
  contrast: string | null;
}

const listTrials = (numbers: number[]) =>
  numbers.length === 1 ? `trial ${numbers[0]}` : `trials ${numbers.slice(0, -1).join(', ')} and ${numbers[numbers.length - 1]}`;

/** The rotation at full size, and which way it pushed the cursor. */
function rotationOf(preset: PresetConfig) {
  const p = preset.perturbation;
  const full = p.kind === 'sudden' ? p.angleDeg : p.endDeg;
  const ccw = full >= 0;
  return {
    size: formatDeg(Math.abs(full)),
    push: ccw ? 'counterclockwise' : 'clockwise',
    /** Where on the chart the rotation's own error shows... */
    with: ccw ? 'above' : 'below',
    /** ...and where compensation shows once the rotation is gone. */
    against: ccw ? 'below' : 'above',
  };
}

/** "about 1°" or "a few degrees": how much a gradual preset adds per reach. */
function gradualStep(preset: PresetConfig | undefined): string {
  const p = preset?.perturbation;
  if (!p || p.kind !== 'gradual' || p.rampReaches < 2) return 'a few degrees';
  const step = Math.abs(p.endDeg - p.startDeg) / (p.rampReaches - 1);
  return step < 2 ? `about ${formatDeg(Math.round(step))}` : 'a few degrees';
}

/** The reveal in one sentence, in plain words. */
export function revealSentence(preset: PresetConfig): string {
  const r = rotationOf(preset);
  return preset.perturbation.kind === 'sudden'
    ? `Partway through, without any warning, the cursor’s movement was rotated ${r.size} ${r.push} from your hand’s, all at once.`
    : `Partway through, without any warning, the cursor’s movement began to rotate ${r.push} from your hand’s, a little more on each reach, until it reached ${r.size}.`;
}

/** The three phases of this session's protocol, in order, with everything the chart and cards say about them. */
export function phaseGuide(session: SessionRecord, bands: PhaseBand[], hasBaseline: boolean): PhaseGuide[] {
  const { preset } = session;
  const p = preset.perturbation;
  const r = rotationOf(preset);
  const span = (phase: PhaseName) => {
    const band = bands.find((b) => b.phase === phase);
    return band ? { first: band.firstTrial, text: `Trials ${band.firstTrial}–${band.lastTrial}` } : { first: 0, text: '' };
  };
  const hidden = (phase: PhaseName) => preset.structure[phase].feedback === 'hidden';
  const catches = catchTrialNumbers(preset);
  const canonical = preset.kind === 'canonical';
  const probe = preset.structure.adaptation.catchFeedback === 'hidden';
  const other = otherCanonicalPreset(preset.id);

  const baseline = span('baseline');
  const perturbation = span('adaptation');
  const after = span('aftereffect');

  return [
    {
      phase: 'baseline',
      number: 1,
      title: 'Training (baseline)',
      chartNote: hidden('baseline') ? 'cursor hidden' : 'cursor visible',
      meta: `${baseline.text} · cursor ${hidden('baseline') ? 'hidden' : 'visible'} · no rotation`,
      happened: hidden('baseline')
        ? 'Nothing was changed. The cursor was hidden while you reached, so you could not correct along the way.'
        : 'Nothing was changed.',
      lookFor: hasBaseline
        ? 'Dots scattered around the 0 line, with the running average close to it.'
        : 'Dots close to the 0 line (a straight path), with the running average near it.',
      why: hasBaseline
        ? 'These reaches are your baseline: your normal way of moving, habits included. The 0 line is their average, so the rest of the graph shows how far you moved away from your normal.'
        : 'These reaches are your baseline: your normal way of moving, habits included. Few people move in a perfectly straight line, so the average may sit a little off 0; compare the later phases with this level.',
      catchNote: null,
      contrast: null,
    },
    {
      phase: 'adaptation',
      number: 2,
      title: 'Perturbation',
      chartNote: p.kind === 'sudden' ? `rotated ${r.size}` : `rotation 0° → ${r.size}`,
      meta: `${perturbation.text} · cursor visible · ${p.kind === 'sudden' ? `rotated ${r.size}` : `rotated 0° → ${r.size}`}`,
      happened:
        p.kind === 'sudden'
          ? `From trial ${perturbation.first}, the cursor’s movement was rotated ${r.size} ${r.push} from your hand’s, all at once and without warning.`
          : `From trial ${perturbation.first}, the cursor’s movement was rotated ${r.push} from your hand’s, starting at 0° and growing to ${r.size} over ${p.rampReaches} reaches, without warning.`,
      lookFor:
        p.kind === 'sudden'
          ? `A jump ${r.with} 0 on the first rotated reaches, as the cursor swung off ${r.push}, then the running average drifting back toward 0.`
          : 'Smaller errors than a sudden change causes: with only a little added each time, the running average tends to stay closer to 0.',
      why:
        p.kind === 'sudden'
          ? 'Your brain noticed that the cursor did not go where you meant it to, and adjusted your next movements to shrink that error. That gradual adjustment is adaptation.'
          : 'Each small new error could be corrected before the next one arrived, often without you noticing that anything had changed. That continual adjustment is adaptation.',
      catchNote:
        catches.length === 0
          ? null
          : probe
            ? `Catch ${catches.length === 1 ? 'trial' : 'trials'} (${listTrials(catches)}): the cursor was hidden and the rotation secretly switched off for one reach. If you had adapted, your hand was still compensating, so the reach went the other way: look for a dot ${r.against} 0 (it shows where the cursor would have gone).`
            : `Catch ${catches.length === 1 ? 'trial' : 'trials'} (${listTrials(catches)}): the rotation was secretly switched off for one reach. If you had adapted, your hand was still compensating, so the cursor swung the other way: look for a dot ${r.against} 0.`,
      contrast: !canonical
        ? null
        : p.kind === 'sudden'
          ? `In the gradual version the rotation crept up ${gradualStep(other)} at a time, so each change caused only a small error.`
          : `In the sudden version the full ${r.size} arrived at once, so the first rotated reaches went far off course.`,
    },
    {
      phase: 'aftereffect',
      number: 3,
      title: 'Aftereffect',
      chartNote: hidden('aftereffect') ? 'cursor hidden' : 'cursor visible',
      meta: `${after.text} · cursor ${hidden('aftereffect') ? 'hidden' : 'visible'} · no rotation`,
      happened: hidden('aftereffect')
        ? `From trial ${after.first}, the rotation was removed for good, again without warning, and the cursor was hidden.`
        : `From trial ${after.first}, the rotation was removed for good, without warning. The cursor stayed visible.`,
      lookFor: hidden('aftereffect')
        ? `The running average ${r.against} 0, especially at first: your hand still moving as if the rotation were there.`
        : `The first reach or two ${r.against} 0, then a quick return to 0.`,
      why: hidden('aftereffect')
        ? 'What you learned does not switch off the moment its cause is gone. That leftover change is an aftereffect. With the cursor hidden you saw no error to correct, so it can last for several reaches.'
        : 'What you learned does not switch off the moment its cause is gone. That leftover change is an aftereffect. Because you could see the cursor, you could correct it, so it washes out quickly.',
      catchNote: null,
      contrast: null,
    },
  ];
}

function CatchMark() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false" className="phase-catch-mark">
      <polygon points={diamondPoints(6, 6, 5)} fill={VIZ.catchTrial} />
    </svg>
  );
}

function PhaseCard({ guide }: { guide: PhaseGuide }) {
  return (
    <section className={`phase-card phase-${guide.phase}`} data-testid={`phase-${guide.number}`}>
      <h3>
        <span className="phase-num" aria-hidden="true">
          {guide.number}
        </span>
        {guide.title}
      </h3>
      <p className="phase-meta">{guide.meta}</p>
      <dl>
        <dt>What happened</dt>
        <dd>{guide.happened}</dd>
        <dt>Look for</dt>
        <dd>{guide.lookFor}</dd>
        <dt>Why</dt>
        <dd>{guide.why}</dd>
      </dl>
      {guide.catchNote && (
        <p className="phase-extra" data-testid="phase-catch-note">
          <CatchMark /> {guide.catchNote}
        </p>
      )}
      {guide.contrast && <p className="phase-extra muted">{guide.contrast}</p>}
    </section>
  );
}

export function PhaseResults({ session, points, bands }: { session: SessionRecord; points: TrialPoint[]; bands: PhaseBand[] }) {
  const deviation = useMemo(() => deviationFromStraightLine(points), [points]);
  const guides = useMemo(() => phaseGuide(session, bands, deviation.baselinePct !== null), [session, bands, deviation]);
  // The chart's block labels carry the same numbers and names as the cards below it.
  const chartBands = useMemo(
    () =>
      bands.map((band) => {
        const guide = guides.find((g) => g.phase === band.phase);
        return guide ? { ...band, label: `${guide.number} · ${guide.title}`, note: guide.chartNote } : band;
      }),
    [bands, guides],
  );
  const adjustment = session.reflection?.consciousAdjustment ?? null;
  const adjustmentLabel = ADJUSTMENT_CHOICES.find((c) => c.value === adjustment)?.label ?? null;

  return (
    <>
      <DeviationChart points={points} bands={chartBands} deviation={deviation} />

      <div className="phase-guide">
        {guides.map((guide) => (
          <PhaseCard key={guide.phase} guide={guide} />
        ))}
      </div>

      <p className="strategy-note" data-testid="strategy-answer">
        <strong>On purpose, or not?</strong> Before seeing this page you were asked: <em>“{ADJUSTMENT_QUESTION}”</em>{' '}
        {adjustmentLabel ? (
          <>
            You answered: <strong>{adjustmentLabel}</strong>.
          </>
        ) : (
          <>You did not answer.</>
        )}{' '}
        Explicit (conscious) strategies and implicit recalibration can both contribute to adaptation — and both can
        produce aftereffects.
      </p>
    </>
  );
}
