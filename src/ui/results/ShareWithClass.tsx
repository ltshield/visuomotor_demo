/**
 * ShareWithClass.tsx — the opt-in section at the bottom of the results page
 * that adds an anonymous summary of this session to a class view.
 *
 * WHERE IT GOES. Every share appears in the everyone view (`/class/ALL`). A
 * student who also types a section code appears in that section's view too.
 * The session is stored once either way, so it is never counted twice.
 *
 * RULES
 *   - Explicit opt-in. Nothing is sent until the student presses the button.
 *     The section code is optional and never pre-filled, not even from the
 *     address, and nothing is ever sent automatically.
 *   - Only the compact summary leaves the browser (see core/classShare.ts);
 *     the full session, with its mouse traces, stays local. The section shows
 *     exactly what would be sent before the student decides.
 *   - Only a first run is shared. A second run in the same visit was made
 *     knowing the design, so adding it to class data would mislead.
 *
 * Key export: `ShareWithClass`.
 */

import { useMemo, useState, type FormEvent } from 'react';
import { buildClassSubmission } from '../../core/classShare';
import { CLASS_CODE_MAX, EVERYONE_CODE, NO_SECTION, normalizeClassCode } from '../../core/classWire';
import type { SessionRecord } from '../../core/record';
import { submitToClass, type FetchLike } from '../classClient';

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'done'; classCode: string } | { kind: 'error'; message: string };

interface ShareWithClassProps {
  session: SessionRecord;
  /** Called after a successful share, with the class code as stored. */
  onShared?: (classCode: string) => void;
  /** Injectable for tests. */
  fetchImpl?: FetchLike;
}

export function ShareWithClass({ session, onShared, fetchImpl }: ShareWithClassProps) {
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  // What would be sent, shown before the student decides. (The class code and time are filled in on sending.)
  const preview = useMemo(() => buildClassSubmission(session, '', new Date(0)), [session]);
  const repeatRun = session.runNumber > 1;

  const share = async (e: FormEvent) => {
    e.preventDefault();
    if (status.kind === 'sending') return;
    const typed = code.trim();
    const section = typed === '' ? NO_SECTION : normalizeClassCode(typed);
    if (section === null) {
      setStatus({
        kind: 'error',
        message: `A section code is letters and numbers only, up to ${CLASS_CODE_MAX} characters, with no spaces. Check the code your professor gave you, or leave it blank.`,
      });
      return;
    }
    setStatus({ kind: 'sending' });
    // "ALL" names the everyone view, which every share reaches anyway: send it as no section.
    const sent = section === EVERYONE_CODE ? NO_SECTION : typed;
    const result = await submitToClass(buildClassSubmission(session, sent, new Date()), fetchImpl);
    if (result.ok) {
      setStatus({ kind: 'done', classCode: result.classCode });
      onShared?.(result.classCode);
    } else {
      setStatus({ kind: 'error', message: result.message });
    }
  };

  return (
    <section className="card share" data-testid="share-with-class">
      <h3>Share your results with the class</h3>
      {repeatRun ? (
        <p className="muted" data-testid="share-unavailable">
          Only the first run of a visit can be shared. This was run {session.runNumber}, made after you had seen what
          the activity involves, so it would not be comparable with other people’s first runs.
        </p>
      ) : (
        <>
          <p className="small muted">
            Optional. This adds an <strong>anonymous</strong> summary to the class view of everyone who has shared, and,
            if you enter a section code, to your section’s view as well: two numbers per reach (the direction your hand
            set off in, and how far the cursor’s path strayed from the straight line) and whether it was flagged “Too
            slow”, which version you did, and your answers to the questions about adjusting your aim and what you
            moved the dot with. No name, no movement traces and nothing about this computer is sent, and nobody can
            tell which line is yours.
          </p>
          <form className="share-form" onSubmit={share}>
            <div className="share-code">
              <label className="field-label" htmlFor="class-code">
                Section code <span className="muted">(optional)</span>
              </label>
              <input
                id="class-code"
                type="text"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (status.kind === 'error') setStatus({ kind: 'idle' });
                }}
                maxLength={CLASS_CODE_MAX + 4}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-describedby="share-code-hint share-status"
              />
              <p className="small muted" id="share-code-hint">
                Only if your professor gave you one. It adds you to your section’s view as well.
              </p>
            </div>
            <div className="share-action">
              <button type="submit" className="button primary share-button" disabled={status.kind === 'sending'}>
                {status.kind === 'sending' ? 'Sharing…' : 'Share anonymously'}
              </button>
              <p className="small muted" data-testid="share-no-code">
                No code needed: you will be added to the class view of everyone.
              </p>
            </div>
          </form>
          <div id="share-status" aria-live="polite">
            {status.kind === 'done' && (
              <p className="share-success" role="status" data-testid="share-success">
                {status.classCode === NO_SECTION ? (
                  'Your data has been added to the class view of everyone.'
                ) : (
                  <>
                    Your data has been added to the class view of everyone and to section {status.classCode}.
                  </>
                )}
              </p>
            )}
            {status.kind === 'error' && (
              <p className="share-error" role="alert" data-testid="share-error">
                {status.message}
              </p>
            )}
          </div>
          <details className="share-preview">
            <summary>See exactly what would be sent</summary>
            <p className="small muted">
              {preview.trials.length} reaches. For each: its position, block, whether it was a catch trial, the
              rotation applied, your initial direction error (<code>err</code>) and the path error of the cursor
              (<code>pe</code>), or none if that reach could not be analysed, and whether the movement took longer than
              the half-second guide (<code>slow</code>; nothing was shown to you about this). Your answer about what you moved the dot with (<code>device</code>) is kept so the
              class data can be cleaned later; it is never shown on the class view. The
              session id below is a random label; it only lets a second press replace your first instead of adding
              you twice, and it is never shown to anyone.
            </p>
            <pre className="share-json" data-testid="share-preview">
              {JSON.stringify({ ...preview, classCode: '(the section code you enter, or nothing)', submittedAt: '(the time you press Share)' }, null, 1)}
            </pre>
          </details>
        </>
      )}
    </section>
  );
}
