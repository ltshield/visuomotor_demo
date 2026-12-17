// @vitest-environment jsdom
/**
 * Results page tests. Chart internals need a real layout engine and are
 * checked by the browser run (e2e/full-session.mjs); here we check what the
 * page says and offers. Sessions run the current (v5, 80-reach) protocol.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assignPreset } from '../../core/assignment';
import { encodeSettings, type InstructorSettings } from '../../core/custom';
import { buildSessionRecord, type SessionRecord } from '../../core/record';
import type { TrialSpec } from '../../core/schedule';
import { createSessionPlan } from '../../core/session';
import { runScriptedSession, scriptedSessionRecord, taskResultFrom } from '../../core/testUtils';
import { ResultsPage } from './ResultsPage';
import { DEVIATION_AXIS_TITLE } from './TrialCharts';

vi.mock('../download', () => ({ downloadText: vi.fn() }));
import { downloadText } from '../download';

const aim = (t: TrialSpec) => (t.phase === 'baseline' ? 3 : t.phase === 'adaptation' ? -35 : -18);
const SUDDEN = scriptedSessionRecord('k7m2', aim);
const GRADUAL = scriptedSessionRecord('p4x9', aim);
const DEMO = scriptedSessionRecord('demo', aim);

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

function renderPage(session: SessionRecord, onTryOther = vi.fn()) {
  const other =
    session.preset.id === 'rotation-sudden-45-v5' ? 'Gradual 0°→45° rotation' : session.preset.id === 'rotation-gradual-45-v5' ? 'Sudden 45° rotation' : null;
  const view = render(<ResultsPage session={session} otherVersionLabel={other} onTryOther={onTryOther} />);
  return { ...view, onTryOther, text: () => view.container.textContent ?? '' };
}

afterEach(() => {
  cleanup();
  vi.mocked(downloadText).mockClear();
});
describe('the results page', () => {
  it('reveals the version in one plain sentence, without the list of facts', () => {
    const { text } = renderPage(SUDDEN);
    expect(screen.getByTestId('revealed-condition').textContent).toBe('Sudden 45° rotation');
    expect(text()).toContain('Partway through, without any warning, the cursor’s movement was rotated 45° counterclockwise from your hand’s, all at once.');
    expect(document.querySelector('.facts')).toBeNull();
    expect(text()).not.toContain('Time taken');
  });

  it('shows one chart, of the displayed cursor’s deviation from a straight line', () => {
    const { container, text } = renderPage(SUDDEN);
    expect(container.querySelectorAll('.viz-card')).toHaveLength(1);
    const chart = container.querySelector('#deviation-chart')?.textContent ?? '';
    expect(chart).toContain('How far the cursor strayed from a straight line on each reach');
    expect(chart).toContain('how far the displayed cursor’s path ran to the side of the straight line to the target, where 0 is a straight path');
    expect(chart).toContain('Where the cursor was hidden, the dot shows where it would have gone.');
    // No baseline is subtracted any more.
    expect(text()).not.toContain('compared with your normal reaches');
    // The vertical axis is named, to the left of the clockwise / counterclockwise key.
    expect(DEVIATION_AXIS_TITLE.join(' ')).toBe('Deviation of displayed cursor from straight line (as a percentage of distance to target)');
  });

  it('draws a running average through the dots and says what it is', () => {
    const { container } = renderPage(SUDDEN);
    const chart = container.querySelector('#deviation-chart')?.textContent ?? '';
    expect(chart).toContain('Running average of 5 reaches');
    expect(chart).toContain('The thick line is your running average over 5 reaches (catch trials left out)');
    expect(chart).toContain('follow the running average rather than single dots');
  });

  it('explains the three phases in order, numbered as on the chart: what happened, what to look for, why', () => {
    renderPage(SUDDEN);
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
    expect(cards[2]).toContain('The first reaches below 0, then the running average working its way back toward your training level.');
    expect(cards[2]).toContain('That leftover change is an aftereffect.');
    expect(cards[2]).toContain('it fades as you go; how quickly varies a lot from person to person');
    for (const card of cards) {
      expect(card).toContain('What happened');
      expect(card).toContain('Look for');
      expect(card).toContain('Why');
    }
  });

  it('explains the catch trials where they happen, and contrasts the other version in one line', () => {
    renderPage(SUDDEN);
    expect(screen.getByTestId('phase-catch-note').textContent).toContain(
      'Catch trials (trials 59 and 63): the cursor was hidden and the rotation secretly switched off for one reach.',
    );
    expect(screen.getByTestId('phase-catch-note').textContent).toContain('it shows where the cursor would have gone');
    expect(screen.getByTestId('phase-2').textContent).toContain('In the gradual version the rotation crept up about 1° at a time');
  });

  it('describes the gradual ramp and what it means for the errors', () => {
    renderPage(GRADUAL);
    const card = screen.getByTestId('phase-2').textContent ?? '';
    expect(card).toContain('rotated 0° → 45°');
    expect(card).toContain('starting at 0° and growing to 45° over 40 reaches');
    expect(card).toContain('the running average tends to stay closer to 0');
    expect(card).toContain('In the sudden version the full 45° arrived at once');
  });

  it('shows the strategy answer with the note on explicit and implicit learning', () => {
    renderPage({ ...SUDDEN, reflection: { skipped: false, noticed: '', consciousAdjustment: 'somewhat', changedAim: null, device: 'mouse' } });
    const note = screen.getByTestId('strategy-answer').textContent ?? '';
    expect(note).toContain('You answered: Somewhat.');
    expect(note).toContain('Explicit (conscious) strategies and implicit recalibration can both contribute to adaptation — and both can produce aftereffects.');
  });

  it('never promises an effect', () => {
    const { text } = renderPage(SUDDEN);
    expect(text()).toContain('some people show only a small effect, which is normal');
    expect(text()).not.toMatch(/you (will|should) (see|show)|guarantee/i);
  });

  it('still offers the downloads, class sharing and the other version, unnumbered', () => {
    const { text, onTryOther } = renderPage(SUDDEN);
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
    renderPage(customSession({ schedule: 'sudden', angleDeg: 30, tier: 'quick', aftereffect: 'visible', catchTrials: false }));
    expect(screen.getByTestId('phase-2').textContent).toContain('rotated 30°');
    expect(screen.queryByTestId('phase-catch-note')).toBeNull();
    // A custom protocol is not one of the two standard versions, so there is no "other version" line.
    expect(screen.getByTestId('phase-2').textContent).not.toContain('In the gradual version');
    const after = screen.getByTestId('phase-3').textContent ?? '';
    expect(after).toContain('cursor visible');
    expect(after).toContain('The first reaches below 0, then the running average working its way back toward your training level.');
    expect(after).toContain('it fades as you go; how quickly varies a lot from person to person');
  });

  it('follows the Quick Demo’s shorter schedule', () => {
    renderPage(DEMO);
    expect(screen.getByTestId('phase-1').textContent).toContain('Trials 1–8');
    expect(screen.getByTestId('phase-2').textContent).toContain('Trials 9–32');
    expect(screen.getByTestId('phase-catch-note').textContent).toContain('Catch trials (trials 29 and 31)');
    expect(screen.getByTestId('phase-3').textContent).toContain('Trials 33–40');
  });

  it('describes a hidden-cursor aftereffect when a custom protocol asks for one', () => {
    renderPage(customSession({ schedule: 'sudden', angleDeg: 45, tier: 'standard', aftereffect: 'hidden', catchTrials: true }));
    const after = screen.getByTestId('phase-3').textContent ?? '';
    expect(after).toContain('cursor hidden');
    expect(after).toContain('especially at first');
  });
});

describe('labels, repeat runs and custom protocols', () => {
  it('labels the Quick Demo and offers no other version', () => {
    const { text } = renderPage(DEMO);
    expect(text()).toContain('Quick Demo: a shortened version, not comparable with the standard activity');
    expect(screen.queryByRole('button', { name: 'Try the other version' })).toBeNull();
  });

  it('warns about carry-over on a repeat run', () => {
    const { text } = renderPage({ ...GRADUAL, runNumber: 2, previousPresetIds: ['rotation-sudden-45-v5'] });
    expect(text()).toContain('This was run 2 of this visit');
  });

  it('labels a custom protocol as such', () => {
    renderPage(customSession({ schedule: 'sudden', angleDeg: 30, tier: 'standard', aftereffect: 'visible', catchTrials: true }));
    expect(screen.getByTestId('custom-badge').textContent).toBe('Custom protocol: set up by your instructor, not comparable with the standard versions');
    expect(screen.getByTestId('revealed-condition').textContent).toBe('Custom: sudden 30° rotation');
    expect(screen.queryByRole('button', { name: 'Try the other version' })).toBeNull();
  });
});

describe('participant-only data', () => {
  it('shows no class, population or other-people results and makes no significance claims', () => {
    for (const session of [SUDDEN, GRADUAL, DEMO]) {
      const { text, unmount } = renderPage(session);
      expect(text()).not.toMatch(
        /class (average|mean|results)|population (average|mean)|other (students|participants) (scored|averaged|showed)|percentile|typical participant|p\s*[<=]\s*0?\.\d|statistically significant|significantly/i,
      );
      unmount();
    }
  });
});

describe('downloads', () => {
  it('offers the session JSON and both CSV files, named after the protocol', () => {
    renderPage(SUDDEN);
    fireEvent.click(screen.getByRole('button', { name: 'Download session file (JSON)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download one row per reach (CSV)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download one row per mouse sample (CSV)' }));
    const calls = vi.mocked(downloadText).mock.calls;
    expect(calls.map((c) => c[0])).toEqual([
      'motor-learning_rotation-sudden-45-v5_20261114-1530_session.json',
      'motor-learning_rotation-sudden-45-v5_20261114-1530_trials.csv',
      'motor-learning_rotation-sudden-45-v5_20261114-1530_events.csv',
    ]);
    expect(calls.map((c) => c[2])).toEqual(['application/json', 'text/csv', 'text/csv']);
    const saved = JSON.parse(calls[0][1]) as SessionRecord;
    expect(saved.trials).toHaveLength(80);
    expect(calls[1][1].split('\n')[0]).toContain('hand_initial_direction_error_deg');
    expect(calls[2][1].split('\n')[0]).toContain('hand_lateral');
  });
});