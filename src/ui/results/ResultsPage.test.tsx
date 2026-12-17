// @vitest-environment jsdom
/**
 * Results page tests. Chart internals need a real layout engine and are
 * checked by the browser run (e2e/full-session.mjs); here we check what the
 * page says and offers.
 *
 * The page has two levels of detail. Students see the simple one (first
 * describe block). The detailed one is switched off but kept, so the rest of
 * this file checks it still works: the reveal facts, the callout, the
 * debrief, the tables, the inspector and the downloads.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SessionRecord } from '../../core/record';
import type { TrialSpec } from '../../core/schedule';
import { assignPreset } from '../../core/assignment';
import { encodeSettings, type InstructorSettings } from '../../core/custom';
import { buildSessionRecord } from '../../core/record';
import { createSessionPlan } from '../../core/session';
import { runScriptedSession, scriptedSessionRecord, scriptedV4SessionRecord, taskResultFrom } from '../../core/testUtils';
import { catchInterpretation } from './CatchCallout';
import { METRIC_INFO } from './InfoNote';
import { catchCallout } from './model';
import { ResultsPage } from './ResultsPage';
import { DEVIATION_AXIS_TITLE } from './TrialCharts';

vi.mock('../download', () => ({ downloadText: vi.fn() }));
import { downloadText } from '../download';

const aim = (t: TrialSpec) => (t.phase === 'baseline' ? 3 : t.phase === 'adaptation' ? -35 : -18);
const sudden = scriptedV4SessionRecord('k7m2', aim);
const gradual = scriptedV4SessionRecord('p4x9', aim);
const demo = scriptedV4SessionRecord('demo', aim);
/** Today's protocols (v5): 80 reaches, cursor shown in training and aftereffect, catch probes at trials 59 and 63. */
const sudden5 = scriptedSessionRecord('k7m2', aim);
const gradual5 = scriptedSessionRecord('p4x9', aim);
const demo5 = scriptedSessionRecord('demo', aim);

/** A complete scripted session run through a custom link built from instructor settings. */
function customSession(settings: InstructorSettings): SessionRecord {
  const plan = createSessionPlan({
    assignment: assignPreset(null, () => 0, encodeSettings(settings)),
    seed: 77,
    sessionId: 'custom-session',
    previousPresetIds: [],
    now: new Date('2026-11-14T15:30:00.000Z'),
  });
  const { engine, driver } = runScriptedSession(plan.preset, plan.schedule, aim);
  return buildSessionRecord(plan, taskResultFrom(engine, 1000, driver.t), null);
}

function renderPage(session: SessionRecord, detailed: boolean, onTryOther = vi.fn()) {
  const other =
    session.preset.id === 'rotation-sudden-45-v4' || session.preset.id === 'rotation-sudden-45-v5'
      ? 'Gradual 0°→45° rotation'
      : session.preset.id === 'rotation-gradual-45-v4' || session.preset.id === 'rotation-gradual-45-v5'
        ? 'Sudden 45° rotation'
        : null;
  const view = render(<ResultsPage session={session} otherVersionLabel={other} onTryOther={onTryOther} detailed={detailed} />);
  return { ...view, onTryOther, text: () => view.container.textContent ?? '' };
}

/**
 * The DETAILED results page: switched off for students, but kept and tested so
 * it can be switched back on. Most tests in this file are about it.
 */
const renderResults = (session: SessionRecord, onTryOther = vi.fn()) => renderPage(session, true, onTryOther);

/** The page students actually see: the reveal, one chart, the three phases and the next steps. */
const renderSimple = (session: SessionRecord, onTryOther = vi.fn()) => renderPage(session, false, onTryOther);

afterEach(() => {
  cleanup();
  vi.mocked(downloadText).mockClear();
});

describe('the page students see (simple, the default)', () => {
  it('is the default: App renders the page without the detailed switch', () => {
    const view = render(<ResultsPage session={sudden} otherVersionLabel={null} onTryOther={vi.fn()} />);
    expect(view.container.querySelector('#deviation-chart')).not.toBeNull();
    expect(view.container.querySelector('#direction-error-chart')).toBeNull();
  });

  it('reveals the version in one plain sentence, without the list of facts', () => {
    const { text } = renderSimple(sudden5);
    expect(screen.getByTestId('revealed-condition').textContent).toBe('Sudden 45° rotation');
    expect(text()).toContain('Partway through, without any warning, the cursor’s movement was rotated 45° counterclockwise from your hand’s, all at once.');
    expect(document.querySelector('.facts')).toBeNull();
    expect(text()).not.toContain('Time taken');
  });

  it('shows one chart, of the displayed cursor’s deviation from a straight line, and none of the detailed analysis', () => {
    const { container, text } = renderSimple(sudden5);
    expect(container.querySelectorAll('.viz-card')).toHaveLength(1);
    const chart = container.querySelector('#deviation-chart')?.textContent ?? '';
    expect(chart).toContain('How far the cursor strayed from a straight line on each reach');
    expect(chart).toContain('how far the displayed cursor’s path ran to the side of the straight line to the target, where 0 is a straight path');
    expect(chart).toContain('Where the cursor was hidden, the dot shows where it would have gone.');
    // No baseline is subtracted any more.
    expect(text()).not.toContain('compared with your normal reaches');
    // The vertical axis is named, to the left of the clockwise / counterclockwise key.
    expect(DEVIATION_AXIS_TITLE.join(' ')).toBe('Deviation of displayed cursor from straight line (as a percentage of distance to target)');
    for (const gone of ['catch-callout', 'aim-vs-steering', 'speed-fact']) expect(screen.queryByTestId(gone)).toBeNull();
    for (const selector of ['#direction-error-chart', '#path-error-chart', '.summary-table', '.trial-table', '.path-panel', '#trial-inspector', '.results-toolbar', '.debrief', '.info-button']) {
      expect(container.querySelector(selector)).toBeNull();
    }
  });

  it('draws a running average through the dots and says what it is', () => {
    const { container } = renderSimple(sudden5);
    const chart = container.querySelector('#deviation-chart')?.textContent ?? '';
    expect(chart).toContain('Running average of 5 reaches');
    expect(chart).toContain('The thick line is your running average over 5 reaches (catch trials left out)');
    expect(chart).toContain('follow the running average rather than single dots');
  });

  it('explains the three phases in order, numbered as on the chart: what happened, what to look for, why', () => {
    renderSimple(sudden5);
    const cards = [1, 2, 3].map((n) => screen.getByTestId(`phase-${n}`).textContent ?? '');
    expect(cards[0]).toContain('Training (baseline)');
    expect(cards[0]).toContain('Trials 1–16 · cursor visible · no rotation');
    expect(cards[0]).toContain('Dots close to the 0 line (a straight path)');
    expect(cards[0]).toContain('Few people move in a perfectly straight line');
    expect(cards[1]).toContain('Perturbation');
    expect(cards[1]).toContain('Trials 17–64 · cursor visible · rotated 45°');
    expect(cards[1]).toContain('A jump above 0 on the first rotated reaches');
    expect(cards[1]).toContain('That gradual adjustment is adaptation.');
    expect(cards[2]).toContain('Aftereffect');
    expect(cards[2]).toContain('Trials 65–80 · cursor visible · no rotation');
    expect(cards[2]).toContain('The first reach or two below 0, then a quick return to 0.');
    expect(cards[2]).toContain('That leftover change is an aftereffect.');
    expect(cards[2]).toContain('it washes out quickly');
    for (const card of cards) {
      expect(card).toContain('What happened');
      expect(card).toContain('Look for');
      expect(card).toContain('Why');
    }
  });

  it('explains the catch trials where they happen, and contrasts the other version in one line', () => {
    renderSimple(sudden5);
    expect(screen.getByTestId('phase-catch-note').textContent).toContain(
      'Catch trials (trials 59 and 63): the cursor was hidden and the rotation secretly switched off for one reach.',
    );
    expect(screen.getByTestId('phase-catch-note').textContent).toContain('it shows where the cursor would have gone');
    expect(screen.getByTestId('phase-2').textContent).toContain('In the gradual version the rotation crept up about 1° at a time');
  });

  it('describes the gradual ramp and what it means for the errors', () => {
    renderSimple(gradual5);
    const card = screen.getByTestId('phase-2').textContent ?? '';
    expect(card).toContain('rotated 0° → 45°');
    expect(card).toContain('starting at 0° and growing to 45° over 40 reaches');
    expect(card).toContain('the running average tends to stay closer to 0');
    expect(card).toContain('In the sudden version the full 45° arrived at once');
  });

  it('shows the strategy answer with the note on explicit and implicit learning', () => {
    renderSimple({ ...sudden, reflection: { skipped: false, noticed: '', consciousAdjustment: 'somewhat', changedAim: null, device: 'mouse' } });
    const note = screen.getByTestId('strategy-answer').textContent ?? '';
    expect(note).toContain('You answered: Somewhat.');
    expect(note).toContain('Explicit (conscious) strategies and implicit recalibration can both contribute to adaptation — and both can produce aftereffects.');
  });

  it('never promises an effect', () => {
    const { text } = renderSimple(sudden);
    expect(text()).toContain('some people show only a small effect, which is normal');
    expect(text()).not.toMatch(/you (will|should) (see|show)|guarantee/i);
  });

  it('still offers the downloads, class sharing and the other version, unnumbered', () => {
    const { text, onTryOther } = renderSimple(sudden);
    expect(screen.getByRole('heading', { name: 'Keep your data' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Share with your class (optional)' })).toBeTruthy();
    expect(text()).toContain('Nothing has been sent anywhere.');
    fireEvent.click(screen.getByRole('button', { name: 'Download session file (JSON)' }));
    expect(downloadText).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('share-with-class')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try the other version' }));
    expect(onTryOther).toHaveBeenCalledTimes(1);
  });

  it('follows custom protocols: rotation size, no catch trials, a visible-cursor aftereffect', () => {
    renderSimple(customSession({ schedule: 'sudden', angleDeg: 30, tier: 'quick', aftereffect: 'visible', catchTrials: false }));
    expect(screen.getByTestId('phase-2').textContent).toContain('rotated 30°');
    expect(screen.queryByTestId('phase-catch-note')).toBeNull();
    // A custom protocol is not one of the two standard versions, so there is no "other version" line.
    expect(screen.getByTestId('phase-2').textContent).not.toContain('In the gradual version');
    const after = screen.getByTestId('phase-3').textContent ?? '';
    expect(after).toContain('cursor visible');
    expect(after).toContain('The first reach or two below 0, then a quick return to 0.');
    expect(after).toContain('it washes out quickly');
  });

  it('follows the Quick Demo’s shorter schedule', () => {
    renderSimple(demo5);
    expect(screen.getByTestId('phase-1').textContent).toContain('Trials 1–8');
    expect(screen.getByTestId('phase-2').textContent).toContain('Trials 9–32');
    expect(screen.getByTestId('phase-catch-note').textContent).toContain('Catch trials (trials 29 and 31)');
    expect(screen.getByTestId('phase-3').textContent).toContain('Trials 33–40');
  });

  it('describes a hidden-cursor aftereffect when a custom protocol asks for one', () => {
    renderSimple(customSession({ schedule: 'sudden', angleDeg: 45, tier: 'standard', aftereffect: 'hidden', catchTrials: true }));
    const after = screen.getByTestId('phase-3').textContent ?? '';
    expect(after).toContain('cursor hidden');
    expect(after).toContain('especially at first');
  });
});

describe('reveal', () => {
  it('names the condition and how the rotation was introduced (sudden)', () => {
    const { text } = renderResults(sudden5);
    expect(screen.getByTestId('revealed-condition').textContent).toBe('Sudden 45° rotation');
    expect(text()).toContain('rotated +45° (counterclockwise) all at once, on every one of the 46 non-catch reaches');
    expect(text()).toContain('It was set by the link you opened.');
  });

  it('describes the ramp for the gradual condition', () => {
    const { text } = renderResults(gradual5);
    expect(screen.getByTestId('revealed-condition').textContent).toBe('Gradual 0°→45° rotation');
    expect(text()).toContain('grew from 0° to +45° (counterclockwise) in 39 equal steps of about 1.15°');
    expect(text()).toContain('then stayed at +45° for the remaining 6');
  });

  it('says when the condition was assigned at random', () => {
    const random: SessionRecord = {
      ...sudden,
      assignment: { ...sudden.assignment, method: 'random-50-50', linkCode: null },
    };
    expect(renderResults(random).text()).toContain('chosen at random (a 50/50 coin flip) when you pressed Start');
  });

  it('shows the actual completion time and how many reaches were analysed', () => {
    const { text } = renderResults(sudden);
    expect(text()).toMatch(/Time taken\d+ min \d+ s from pressing Start to your last reach/);
    expect(text()).toContain('Reaches analysed40 of 40');
  });

  it('labels the Quick Demo and does not offer another condition', () => {
    const { text } = renderResults(demo);
    expect(text()).toContain('Quick Demo: a shortened version, not comparable with the standard activity');
    expect(screen.queryByRole('button', { name: 'Try the other version' })).toBeNull();
  });

  it('warns about carry-over on a repeat run', () => {
    const second: SessionRecord = { ...gradual, runNumber: 2, previousPresetIds: ['rotation-sudden-45-v4'] };
    const { text } = renderResults(second);
    expect(text()).toContain('This was run 2 of this visit');
    expect(text()).toContain('the two runs are not a fair comparison of the versions');
  });
});

describe('catch trial callout', () => {
  /** The session with its first catch trial (20) given a chosen initial direction, or no usable value. */
  function withFirstCatch(session: SessionRecord, value: number | null): SessionRecord {
    return {
      ...session,
      summary: {
        ...session.summary,
        catchTrials: session.summary.catchTrials.map((c, i) => (i === 0 ? { ...c, valueDeg: value } : c)),
      },
    };
  }

  it('sits near the top: after the reveal and before the first chart', () => {
    renderResults(sudden);
    const callout = screen.getByTestId('catch-callout');
    const reveal = screen.getByTestId('reveal');
    const firstChart = document.querySelector('.viz-card') as HTMLElement;
    expect(reveal.compareDocumentPosition(callout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(callout.compareDocumentPosition(firstChart) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('names the trial and gives the value with its sign and direction in words', () => {
    renderResults(withFirstCatch(sudden, -48.5));
    const callout = screen.getByTestId('catch-callout');
    expect(callout.textContent).toContain('On trial 20, the rotation was secretly removed without warning.');
    expect(screen.getByTestId('catch-callout-value').textContent).toBe('−48.5° (clockwise)');
    expect(callout.textContent).toContain('Your hand deviated −48.5° (clockwise) — most or all of the 45° it takes to cancel the rotation.');
    expect(callout.textContent).toContain('your aiming had recalibrated');
    // The mechanism is left open: one reach cannot separate strategy from implicit recalibration.
    expect(callout.textContent).toContain('whether through a deliberate strategy, through recalibration you were not aware of, or both');
    expect(callout.textContent).toContain('your baseline reaches, before any rotation, averaged +3° (counterclockwise)');
  });

  it('does not claim recalibration when the reach does not show it', () => {
    renderResults(withFirstCatch(sudden, 1.2));
    const text = screen.getByTestId('catch-callout').textContent ?? '';
    expect(text).toContain('Your hand deviated +1.2° (counterclockwise) — close to where your reaches pointed before any rotation was applied.');
    expect(text).toContain('showed little sign of still compensating');
    expect(text).not.toMatch(/had recalibrated|fully/);
  });

  it('describes a partial shift as partial', () => {
    renderResults(withFirstCatch(sudden, -20));
    const text = screen.getByTestId('catch-callout').textContent ?? '';
    expect(text).toContain('part of the way toward the 45° it takes to cancel the rotation');
    expect(text).not.toMatch(/most or all|had recalibrated/);
  });

  it('shows the second catch trial, and says so, when the first has no usable value', () => {
    renderResults(withFirstCatch(sudden, null));
    const text = screen.getByTestId('catch-callout').textContent ?? '';
    expect(text).toContain('On trial 28, the rotation was secretly removed without warning.');
    expect(text).toContain('The earlier catch trial (trial 20) had no usable value, so this later one is shown instead.');
  });

  it('is omitted when no catch trial has a usable value', () => {
    const none: SessionRecord = {
      ...sudden,
      summary: { ...sudden.summary, catchTrials: sudden.summary.catchTrials.map((c) => ({ ...c, valueDeg: null })) },
    };
    renderResults(none);
    expect(screen.queryByTestId('catch-callout')).toBeNull();
  });

  it('has a wording for every level, none of which predicts or guarantees an effect', () => {
    const base = catchCallout(sudden)!;
    for (const level of ['full', 'partial', 'little', 'opposite', null] as const) {
      const { tail, detail } = catchInterpretation({ ...base, level });
      expect(tail.length).toBeGreaterThan(10);
      expect(`${tail} ${detail}`).not.toMatch(/you (adapted|learned)|your brain|guarantee|will see/i);
    }
  });
});

describe('metric explanations', () => {
  const note = (term: string) => screen.getAllByRole('button', { name: term });

  it('offers a collapsed explanation for each metric, where that metric is shown', () => {
    renderResults(sudden);
    expect(note('Initial direction error').length).toBe(2); // the per-trial chart and the summary table
    expect(note('Catch trial error').length).toBe(3); // the callout, the per-trial chart and the catch charts
    expect(note('Late rotated reaches that look like baseline')).toHaveLength(1);
    expect(note('Path efficiency')).toHaveLength(1);
    expect(note('Movement time')).toHaveLength(1);
    // All collapsed to begin with.
    for (const button of document.querySelectorAll('.info-button')) {
      expect(button.getAttribute('aria-expanded')).toBe('false');
    }
    expect(document.querySelector('.info-text')).toBeNull();
  });

  it('opens and closes on click', () => {
    const { text } = renderResults(sudden);
    const button = note('Path efficiency')[0];
    expect(text()).not.toContain('1.0 = a perfectly straight line');
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(text()).toContain('1.0 = a perfectly straight line from the start to where the reach arrived');
    expect(document.getElementById(button.getAttribute('aria-controls')!)?.textContent).toContain('curved path');
    fireEvent.click(button);
    expect(text()).not.toContain('1.0 = a perfectly straight line');
  });

  it('explains each metric in plain language', () => {
    const { text } = renderResults(sudden);
    for (const button of document.querySelectorAll('.info-button')) fireEvent.click(button);
    expect(text()).toContain('measured a quarter of the way to the target, before you had time to course-correct');
    expect(text()).toContain('Negative = clockwise of the target, positive = counterclockwise');
    expect(text()).toContain('this does NOT mean you stopped adapting');
    expect(text()).toContain('your hand error matched what it would take to cancel the rotation');
    expect(text()).toContain('the rotation was secretly removed for a single reach');
    expect(text()).toContain('It is not a measure of learning');
    expect(text()).toContain('so it is the error you actually saw');
    expect(text()).toContain('If your path error shrank during the rotation block while your initial direction hardly changed');
    expect(Object.keys(METRIC_INFO)).toHaveLength(7);
  });

  it('leaves out the catch-trial note when the session has no catch trials', () => {
    const none: SessionRecord = {
      ...sudden,
      schedule: sudden.schedule.map((t) => ({ ...t, isCatch: false })),
      trials: sudden.trials.map((t) => ({ ...t, isCatch: false })),
      summary: { ...sudden.summary, catchTrials: [] },
    };
    renderResults(none);
    expect(screen.queryAllByRole('button', { name: 'Catch trial error' })).toHaveLength(0);
    expect(note('Initial direction error').length).toBe(2);
  });

  it('adds path efficiency and movement time to the summary and the per-reach table', () => {
    renderResults(sudden);
    const table = document.querySelector('.summary-table') as HTMLElement;
    const headers = [...table.querySelectorAll('thead th')].map((el) => el.textContent);
    expect(headers).toContain('Path efficiency (mean)');
    expect(headers).toContain('Movement time (mean)');
    const baseline = within(table).getByRole('row', { name: /^Baseline reaches/ }).textContent ?? '';
    expect(baseline).toContain('1.00'); // the scripted reaches are straight
    expect(baseline).toMatch(/\d+ ms/);
    const trialHeaders = [...document.querySelectorAll('.trial-table thead th')].map((el) => el.textContent);
    expect(trialHeaders).toContain('Hand path efficiency');
  });
});

describe('strategy-awareness answer', () => {
  const answered = (value: 'yes' | 'somewhat' | 'no' | 'unsure' | null, skipped = false): SessionRecord => ({
    ...sudden,
    reflection: { skipped, noticed: '', consciousAdjustment: value, changedAim: null, device: null },
  });

  it('shows the participant’s own answer in the debrief, with the note', () => {
    for (const [value, label] of [
      ['yes', 'Yes'],
      ['somewhat', 'Somewhat'],
      ['no', 'No'],
      ['unsure', 'I’m not sure'],
    ] as const) {
      const { unmount } = renderResults(answered(value));
      const box = screen.getByTestId('strategy-answer');
      expect(document.querySelector('.debrief')?.contains(box)).toBe(true);
      expect(box.textContent).toContain('“Did you consciously try to adjust where you aimed during the task?”');
      expect(box.textContent).toContain(`You answered: ${label}.`);
      expect(box.textContent).toContain(
        'Explicit (conscious) strategies and implicit recalibration can both contribute to adaptation — and both can produce aftereffects.',
      );
      unmount();
    }
  });

  it('says so when the question was skipped or left blank, and still shows the note', () => {
    for (const session of [answered(null), answered(null, true), { ...sudden, reflection: null }]) {
      const { unmount } = renderResults(session);
      const box = screen.getByTestId('strategy-answer');
      expect(box.textContent).toContain('You did not answer this question.');
      expect(box.textContent).toContain('both can produce aftereffects');
      unmount();
    }
  });
});

describe('custom protocols', () => {
  const custom = customSession({ schedule: 'sudden', angleDeg: 30, tier: 'standard', aftereffect: 'hidden', catchTrials: true });
  const bare = customSession({ schedule: 'gradual', angleDeg: 60, tier: 'quick', aftereffect: 'visible', catchTrials: false });

  it('are labelled as custom on the results page, with their own id', () => {
    const { text } = renderResults(custom);
    expect(screen.getByTestId('custom-badge').textContent).toBe(
      'Custom protocol: set up by your instructor, not comparable with the standard versions',
    );
    expect(screen.getByTestId('revealed-condition').textContent).toBe('Custom: sudden 30° rotation');
    expect(text()).toContain('rotated +30° (counterclockwise) all at once');
    expect(text()).toContain('It was set by the link you opened, which your instructor set up.');
    expect(text()).toContain('Custom protocol: rotation-sudden-30-custom-aehidden-v5');
    expect(text()).toContain('This was a custom protocol set up by your instructor (rotation-sudden-30-custom-aehidden-v5)');
    expect(text()).toContain('should not be compared or pooled with theirs');
  });

  it('are not offered “the other version” and are not called a Quick Demo', () => {
    const { text } = renderResults(custom);
    expect(screen.queryByRole('button', { name: 'Try the other version' })).toBeNull();
    expect(text()).not.toContain('Quick Demo');
    expect(text()).not.toContain('other people did the');
  });

  it('standard sessions carry no custom label', () => {
    renderResults(sudden);
    expect(screen.queryByTestId('custom-badge')).toBeNull();
  });

  it('scale the callout to the chosen angle', () => {
    renderResults(custom);
    // Scripted aim on the catch trial is −35° against a baseline of +3°: more than the 30° rotation.
    expect(screen.getByTestId('catch-callout').textContent).toContain('most or all of the 30° it takes to cancel the rotation');
  });

  it('with catch trials off: no callout, no catch panels, no catch explanations', () => {
    const { text } = renderResults(bare);
    expect(screen.queryByTestId('catch-callout')).toBeNull();
    const titles = [...document.querySelectorAll('.path-panel figcaption strong')].map((el) => el.textContent);
    expect(titles).toEqual(['Baseline', 'First rotated reaches', 'Last rotated reaches', 'First aftereffect reach']);
    expect(screen.queryAllByRole('button', { name: 'Catch trial error' })).toHaveLength(0);
    expect(text()).not.toContain('Catch trials up close');
    expect(text()).not.toMatch(/Catch trials? \(trial/);
    expect(document.querySelector('.viz-legend')?.textContent).not.toBeNull();
  });

  it('with a visible-cursor aftereffect block: says so, and explains what that does', () => {
    const { text } = renderResults(bare);
    expect(text()).toContain('this time the cursor stayed visible while you reached');
    expect(text()).toContain('those reaches were themselves washing the change out');
    expect(text()).not.toContain('the cursor hidden again');
    // The chart's block label reports the cursor as visible in the aftereffect block.
    expect(text()).toContain('Baseline (trials 1–8).');
    expect(text()).toContain('Aftereffect block (trials 33–40).');
  });
});

describe('debrief', () => {
  it('explains adaptation, the removed transformation, catch trials and aftereffects', () => {
    const { text } = renderResults(sudden);
    expect(text()).toContain('visuomotor adaptation');
    expect(text()).toContain('Catch trials (trials 20 and 28).');
    expect(text()).toContain('The rotation was removed for good and the cursor hidden again');
    expect(text()).toContain('aftereffects');
    expect(text()).toContain('Baseline (trials 1–8).');
    expect(text()).toContain('Rotation block (trials 9–32).');
    expect(text()).toContain('Aftereffect block (trials 33–40).');
  });

  it('says strategy and implicit recalibration can both contribute, and explains washout', () => {
    const { text } = renderResults(sudden);
    expect(text()).toMatch(/deliberate strategy/);
    expect(text()).toMatch(/implicit recalibration/);
    expect(text()).toContain('Both can contribute');
    expect(text()).toContain('Washout is the gradual return toward baseline once normal feedback is restored');
    expect(text()).toContain('There was no separate washout block here');
  });

  it('is honest that a short session may show little or nothing', () => {
    const { text } = renderResults(sudden);
    expect(text()).toContain('some show little or no measurable adaptation or aftereffect');
    expect(text()).toContain('teaching defaults, not an optimized research protocol');
  });

  it('does not predict or guarantee an aftereffect', () => {
    const { text } = renderResults(sudden);
    expect(text()).not.toMatch(/you (adapted|learned|showed an aftereffect)|your aftereffect (was|is)|you will see/i);
    expect(text()).toContain('would appear');
  });

  it('follows the Quick Demo schedule in its trial numbers', () => {
    const { text } = renderResults(demo);
    expect(text()).toContain('Baseline (trials 1–4).');
    expect(text()).toContain('Catch trial (trial 10).');
    expect(text()).toContain('This was the Quick Demo');
  });
});

describe('participant-only data', () => {
  it('shows no class, population or other-people results and makes no significance claims', () => {
    for (const session of [sudden, gradual, demo]) {
      const { text, unmount } = renderResults(session);
      expect(text()).not.toMatch(
        /class (average|mean|results)|population (average|mean)|other (students|participants) (scored|averaged|showed)|percentile|typical participant|p\s*[<=]\s*0?\.\d|statistically significant|significantly/i,
      );
      unmount();
    }
  });

  it('states that one person’s data cannot compare the versions', () => {
    expect(renderResults(sudden).text()).toContain('One person’s data cannot show whether the two versions differ');
  });
});

describe('numbers and tables', () => {
  it('summarises the participant’s own reaches', () => {
    renderResults(sudden);
    const table = document.querySelector('.summary-table') as HTMLElement;
    const row = (label: string) => within(table).getByRole('row', { name: new RegExp(`^${label}`) }).textContent ?? '';
    expect(row('Baseline reaches')).toContain('1–8');
    expect(row('Baseline reaches')).toContain('+3°');
    expect(row('First rotated reaches')).toContain('9–12');
    expect(row('Last rotated reaches')).toContain('−35°');
    expect(row('Catch trial 1')).toContain('20');
    expect(row('Catch trial 2')).toContain('28');
    expect(row('First aftereffect reach')).toContain('−18°');
    // Relative to baseline: −18 − 3 = −21.
    expect(row('First aftereffect reach')).toContain('−21°');
    expect(row('All aftereffect reaches')).toContain('8 of 8');
  });

  it('provides a table view with every reach', () => {
    renderResults(sudden);
    const rows = document.querySelectorAll('.trial-table tbody tr');
    expect(rows).toHaveLength(40);
    expect(rows[19].textContent).toContain('catch');
    expect(rows[19].className).toContain('is-catch');
    expect(rows[0].textContent).toContain('hidden');
  });

  it('reports invalid reaches instead of hiding them', () => {
    const withTimeout: SessionRecord = {
      ...sudden,
      trials: sudden.trials.map((t) =>
        t.trialNumber === 5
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
      summary: { ...sudden.summary, trialsValid: 39, trialsTimedOut: 1 },
    };
    const { text } = renderResults(withTimeout);
    expect(text()).toContain('Reaches analysed39 of 40 (1 timed out before reaching the target distance)');
    expect(text()).toContain('No value is plotted for trial 5 (timed out).');
    expect(document.querySelectorAll('.trial-table tbody tr')[4].textContent).toContain('timed out');
  });

  it('says when a reach was analysed although its hold never registered', () => {
    const unregistered: SessionRecord = {
      ...sudden,
      trials: sudden.trials.map((t) =>
        t.trialNumber === 20 ? { ...t, outcome: 'timeout' as const, holdCompleted: false } : t,
      ),
    };
    const { text } = renderResults(unregistered);
    expect(text()).toContain('Reaches analysed40 of 40');
    expect(text()).toContain('On 1 of the analysed reaches the time limit arrived before the hold on the target registered');
    // The catch trial is still plotted and summarised: its outward reach was complete.
    const table = document.querySelector('.summary-table') as HTMLElement;
    expect(within(table).getByRole('row', { name: /^Catch trial 1/ }).textContent).toContain('−35°');
    fireEvent.change(screen.getByLabelText('Trial number'), { target: { value: '20' } });
    expect(document.querySelector('.inspector-details')?.textContent).toContain(
      'Reached the target distance, but time ran out before the hold registered',
    );
  });
});

describe('movement overlays and the hand / cursor switch', () => {
  it('draws every required panel with the recorded paths', () => {
    renderResults(sudden);
    const titles = [...document.querySelectorAll('.path-panel figcaption strong')].map((el) => el.textContent);
    expect(titles).toEqual([
      'Baseline',
      'First rotated reaches',
      'Last rotated reaches',
      'Catch trial 1',
      'Catch trial 2',
      'First aftereffect reach',
    ]);
    // 8 + 4 + 4 + (2 + 1) + (2 + 1) + (8 + 1) paths.
    expect(document.querySelectorAll('.path-panel polyline.path-hit')).toHaveLength(31);
  });

  it('switching to the cursor view changes the charts and explains missing cursor paths', () => {
    const { text } = renderResults(sudden);
    expect(text()).toContain('What you did: initial hand direction on every reach');
    fireEvent.click(screen.getByRole('button', { name: 'The cursor as displayed' }));
    expect(text()).toContain('What you did: initial cursor direction on every reach');
    expect(text()).toContain('The cursor was hidden on these reaches');
    // Only reaches made with a visible cursor have a cursor path: 4 + 4 + 3 + 3.
    expect(document.querySelectorAll('.path-panel polyline.path-hit')).toHaveLength(14);
    expect(screen.getByRole('button', { name: 'The cursor as displayed' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('labels the limits of comparing catch trials with reaches to other targets', () => {
    const { text } = renderResults(sudden);
    expect(text()).toContain('Limits of this comparison.');
    expect(text()).toContain('went to different targets');
  });
});

describe('trial inspector', () => {
  it('steps through individual reaches', () => {
    renderResults(sudden);
    const label = () => document.querySelector('.inspector-slider span')?.textContent;
    expect(label()).toBe('Trial 1 of 40');
    fireEvent.click(screen.getByRole('button', { name: 'Next →' }));
    expect(label()).toBe('Trial 2 of 40');
    fireEvent.change(screen.getByLabelText('Trial number'), { target: { value: '20' } });
    expect(label()).toBe('Trial 20 of 40');
    const details = document.querySelector('.inspector-details')?.textContent ?? '';
    expect(details).toContain('Rotation block · catch trial');
    expect(details).toContain('Cursor rotation0°');
    expect(details).toContain('Initial hand direction−35° (35° clockwise)');
  });

  it('opens the reach whose path is clicked in an overlay panel', () => {
    renderResults(sudden);
    const latePanel = document.querySelectorAll('.path-panel')[2];
    fireEvent.click(latePanel.querySelectorAll('polyline.path-hit')[0]);
    expect(document.querySelector('.inspector-slider span')?.textContent).toBe('Trial 29 of 40');
  });

  it('says so when the cursor was hidden', () => {
    renderResults(sudden);
    expect(document.querySelector('#trial-inspector')?.textContent).toContain(
      'The cursor was hidden during this reach, so only the hand path exists.',
    );
  });

  it('shows the outward reach and, separately, what followed arrival', () => {
    renderResults(sudden);
    fireEvent.change(screen.getByLabelText('Trial number'), { target: { value: '12' } });
    const inspector = document.querySelector('#trial-inspector') as HTMLElement;
    // A rotated reach: the hand and the cursor each have a dashed after-arrival line.
    expect(inspector.querySelectorAll('polyline.inspector-after')).toHaveLength(2);
    expect(inspector.textContent).toContain('After arriving: steering onto the target and holding (not measured)');
    expect(inspector.textContent).toContain('The round marker is where the hand first got as far out as the target');
    const details = document.querySelector('.inspector-details')?.textContent ?? '';
    expect(details).toContain('OutcomeRegistered: cursor held on the target');
    expect(details).toMatch(/Hold registered\d+ ms after the target lit/);
    expect(details).toContain('Hand direction on arrival−35° (35° clockwise)');
  });

  it('describes a registered hidden-cursor reach by distance, not by hitting the target', () => {
    renderResults(sudden);
    const details = document.querySelector('.inspector-details')?.textContent ?? '';
    expect(details).toContain('OutcomeRegistered: hand held at the target distance');
  });
});

describe('downloads and next steps', () => {
  it('offers the session JSON and both CSV files', () => {
    renderResults(sudden);
    fireEvent.click(screen.getByRole('button', { name: 'Download session file (JSON)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download one row per reach (CSV)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download one row per mouse sample (CSV)' }));

    const calls = vi.mocked(downloadText).mock.calls;
    expect(calls.map((c) => c[0])).toEqual([
      'motor-learning_rotation-sudden-45-v4_20261114-1530_session.json',
      'motor-learning_rotation-sudden-45-v4_20261114-1530_trials.csv',
      'motor-learning_rotation-sudden-45-v4_20261114-1530_events.csv',
    ]);
    expect(calls.map((c) => c[2])).toEqual(['application/json', 'text/csv', 'text/csv']);
    const saved = JSON.parse(calls[0][1]) as SessionRecord;
    expect(saved.sessionId).toBe(sudden.sessionId);
    expect(saved.trials).toHaveLength(40);
    expect(calls[1][1].split('\n')[0]).toContain('hand_initial_direction_error_deg');
    expect(calls[2][1].split('\n')[0]).toContain('hand_lateral');
  });

  it('says the data stays in the browser', () => {
    const { text } = renderResults(sudden);
    expect(text()).toContain('Your results exist only in this browser tab');
    expect(text()).toContain('Nothing has been sent anywhere');
  });

  it('offers the other condition only after the debrief, with a carry-over note', () => {
    const { text, onTryOther } = renderResults(sudden);
    expect(text()).toContain('The other standard version is Gradual 0°→45° rotation');
    expect(text()).toContain('carry-over can change what happens');
    fireEvent.click(screen.getByRole('button', { name: 'Try the other version' }));
    expect(onTryOther).toHaveBeenCalledTimes(1);
  });
});

describe('whole-path error', () => {
  it('draws the path-error chart under the direction chart, always for the cursor', () => {
    const { text } = renderResults(sudden);
    expect(document.getElementById('path-error-chart')).not.toBeNull();
    expect(text()).toContain('What you saw: how far the cursor’s whole path strayed from the straight line');
    // It does not follow the hand / cursor switch.
    fireEvent.click(screen.getByRole('button', { name: 'The cursor as displayed' }));
    expect(document.getElementById('path-error-chart')).not.toBeNull();
    expect(text()).toContain('This chart always shows the cursor');
  });

  it('adds path error to the summary and to the per-reach table', () => {
    renderResults(sudden);
    const summary = document.querySelector('.summary-table') as HTMLElement;
    expect(within(summary).getByRole('columnheader', { name: 'Path error (mean)' })).toBeTruthy();
    expect(summary.textContent).toMatch(/[+−]\d+(\.\d)?%/);
    const trialTable = document.querySelector('.trial-table') as HTMLElement;
    expect(within(trialTable).getByRole('columnheader', { name: 'Path error (cursor)' })).toBeTruthy();
  });

  it('contrasts where the hand set off with where it arrived on the last rotated reaches', () => {
    renderResults(sudden);
    const bullet = screen.getByTestId('aim-vs-steering').textContent ?? '';
    expect(bullet).toContain('set off on average 35° clockwise of the target');
    expect(bullet).toContain('it was 35° clockwise of it');
    expect(bullet).toContain('−45° would have cancelled the rotation exactly');
    // The scripted reaches are straight, so there was no steering to speak of.
    expect(bullet).toContain('Your hand arrived about where it set off');
  });
});

describe('the speed instruction', () => {
  it('says when every analysed reach was quick enough', () => {
    renderResults(sudden);
    expect(screen.getByTestId('speed-fact').textContent).toBe('All 40 of your analysed reaches were quicker than the 0.5 s asked for.');
  });

  it('counts the slow reaches, says they still count, and marks them in the table', () => {
    const slow: SessionRecord = { ...sudden, trials: sudden.trials.map((t) => (t.trialNumber <= 3 ? { ...t, tooSlow: true } : t)) };
    renderResults(slow);
    const fact = screen.getByTestId('speed-fact').textContent ?? '';
    expect(fact).toContain('3 of your 40 analysed reaches took longer than the 0.5 s asked for');
    expect(fact).toContain('They are analysed like the others');
    const rows = [...document.querySelectorAll('.trial-table tbody tr')];
    expect(rows[0].textContent).toContain('too slow');
    expect(rows[5].textContent).not.toContain('too slow');
  });

  it('says nothing about speed for a session recorded without the instruction', () => {
    const old: SessionRecord = {
      ...sudden,
      preset: { ...sudden.preset, timing: { ...sudden.preset.timing, maxMovementMs: undefined } },
      trials: sudden.trials.map((t) => ({ ...t, tooSlow: null })),
    };
    renderResults(old);
    expect(screen.queryByTestId('speed-fact')).toBeNull();
  });
});
