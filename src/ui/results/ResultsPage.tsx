/**
 * ResultsPage.tsx — the reveal and the participant's own results: what
 * version they had → ONE chart of how far the displayed cursor strayed from a
 * straight line on each reach, in three numbered phases → what to look for in
 * each phase and why (PhaseResults.tsx) → keep your data → share with the class.
 *
 * The page reads ONLY the SessionRecord (the same object the JSON download
 * contains) and shows ONLY this participant's data: no class averages, no
 * population curves, no significance claims.
 *
 * Nothing leaves the browser from this page unless the participant uses the
 * opt-in "Share your results with the class" section at the bottom, which
 * sends a compact anonymous summary and nothing else (see ShareWithClass.tsx).
 *
 * (A longer analysis page — tables, path overlays, a single-reach inspector,
 * a full debrief — existed until the clean-up; it is kept in git under the tag
 * `archive/detailed-results`.)
 *
 * Key export: `ResultsPage`.
 */

import { useEffect, useMemo, useState } from 'react';
import { eventsToCsv, exportFileNames, sessionToJson, trialsToCsv } from '../../core/export';
import type { SessionRecord } from '../../core/record';
import { downloadText } from '../download';
import { phaseBands, trialPoints } from './model';
import { PhaseResults, revealSentence } from './PhaseResults';
import { ShareWithClass } from './ShareWithClass';

interface ResultsPageProps {
  session: SessionRecord;
  /** Name of the other standard version, or null when there is none to offer (Quick Demo). */
  otherVersionLabel: string | null;
  /** Starts the other version. Called directly from a click so the mouse can be captured. */
  onTryOther: () => void;
}

export function ResultsPage({ session, otherVersionLabel, onTryOther }: ResultsPageProps) {
  const [downloaded, setDownloaded] = useState(false);
  /** The section code this session was shared with ('' for everyone only), once the participant has chosen to share. */
  const [sharedWith, setSharedWith] = useState<string | null>(null);

  const bands = useMemo(() => phaseBands(session), [session]);
  const points = useMemo(() => trialPoints(session), [session]);
  const { preset } = session;

  // Results live only in this tab. Until something has been downloaded, ask the
  // browser to confirm before the tab is closed or reloaded.
  useEffect(() => {
    if (downloaded) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [downloaded]);

  const save = (which: 'json' | 'trials' | 'events') => {
    const names = exportFileNames(session);
    if (which === 'json') downloadText(names.json, sessionToJson(session), 'application/json');
    if (which === 'trials') downloadText(names.trialsCsv, trialsToCsv(session), 'text/csv');
    if (which === 'events') downloadText(names.eventsCsv, eventsToCsv(session), 'text/csv');
    setDownloaded(true);
  };

  return (
    <main className="page wide results">
      <h1>Your results</h1>
      {preset.kind === 'demo' && <p className="badge">Quick Demo: a shortened version, not comparable with the standard activity</p>}
      {preset.kind === 'custom' && (
        <p className="badge" data-testid="custom-badge">
          Custom protocol: set up by your instructor, not comparable with the standard versions
        </p>
      )}

      <section className="card reveal" data-testid="reveal">
        <p className="lede">
          You did the <strong data-testid="revealed-condition">{preset.label}</strong> version. {revealSentence(preset)}
        </p>
        {session.runNumber > 1 && (
          <p className="notice" style={{ marginBottom: 0 }}>
            This was run {session.runNumber} of this visit. You already knew what the activity involves, so practice
            and carry-over from the earlier run can affect these results.
          </p>
        )}
      </section>

      <PhaseResults session={session} points={points} bands={bands} />

      <h2>Keep your data</h2>      <section className="card">
        <p>
          Your results exist only in this browser tab and disappear when it is closed or reloaded.{' '}
          {sharedWith === null
            ? 'Nothing has been sent anywhere.'
            : `The only thing that has left this browser is the anonymous summary you chose to share with the class${sharedWith ? ` (section ${sharedWith})` : ''}.`}{' '}
          Download the files, or take screenshots, if you want to keep them.
        </p>
        <div className="button-row">
          <button type="button" className="button primary" onClick={() => save('json')}>
            Download session file (JSON)
          </button>
          <button type="button" className="button" onClick={() => save('trials')}>
            Download one row per reach (CSV)
          </button>
          <button type="button" className="button" onClick={() => save('events')}>
            Download one row per mouse sample (CSV)
          </button>
        </div>
        <p className="viz-footnote">
          The JSON file contains everything: the exact protocol and seed, every mouse sample, and all the values on
          this page. The CSV files open in a spreadsheet. {preset.kind === 'custom' ? 'Custom protocol' : 'Preset'}:{' '}
          <code>{preset.id}</code>.
        </p>
      </section>

      <h2>Share with your class (optional)</h2>
      <ShareWithClass session={session} onShared={setSharedWith} />

      {otherVersionLabel && (
        <>
          <h2>Try the other version</h2>
          <section className="card">
            <p>
              The other standard version is <strong>{otherVersionLabel}</strong>. You are welcome to try it now, but
              you already know what the activity involves and have just practised it, so carry-over can change what
              happens. Treat a second run as exploration, not as a fair comparison of the two versions.
            </p>
            <div className="button-row">
              <button type="button" className="button" onClick={onTryOther}>
                Try the other version
              </button>
              <span className="muted small">Your current results will be replaced. Download them first if you want them.</span>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
