# Testing

| Layer | Command | What it covers |
|---|---|---|
| Type check | `npm run typecheck` | The whole code base under strict TypeScript, including the server routes. |
| Unit tests | `npm test` | Protocol and presets, trial engine, analysis, the saved record and exports, the results chart's numbers and page, concealment, the instructor page, the class-data API (against a real SQLite database standing in for D1) and the class view. Seconds, no browser. |
| Full browser run | `npm run e2e` | A complete session in the installed Chrome or Edge through real Pointer Lock, with a simulated participant. |
| Browser run with class sharing | see below | The same against Cloudflare's local runtime and a local D1 database: a share to an uncreated section is refused, the section is created, the session is shared and checked on the section and everyone views. |
| **Human check** | (manual) | v5 still needs a person with a physical mouse. Checklist below. |

`npm run verify` runs the type check, unit tests, build and one browser run, in order.

## What the tests guarantee

- **Released protocols never change.** Frozen snapshots fail if a released preset (v5, or the retired v4) is edited; changes need a new version.
- **The two standard versions differ only in how the rotation is introduced**, and no custom setting ever produces a standard preset's id, so data is never pooled across protocols.
- **What is recorded is what happened.** A scripted participant with known aim must come back out of the record, the downloads and the chart data unchanged: initial direction, the whole-path error of each straight reach, the applied rotation on every trial.
- **Nothing gives the design away before the reveal:** no revealing words on the welcome, task and reflection screens, identical task markup in every condition, and no text at all during reaching.
- **Class sharing is anonymous and safe:** only known fields are stored, nothing identifying is returned, unknown section codes are refused, sessions are never counted twice, and every server answer (or a missing server) becomes a sentence a student or professor can act on.

## Latest results (17 December 2026)

- **Unit tests:** all pass (`npm test`).
- **Browser runs, v5:** Sudden with class sharing to a new section, 103 / 103 checks; Gradual with class sharing, 101 / 101; Custom link (sudden 30°, Quick, no catch trials), 92 / 92. In every run the recorded initial direction matched the simulated participant's aim to within 1.5°, and the gradual rotation rose 0, 1.15, 2.31 … to 45° over 40 reaches.

The browser input is synthesized through the browser's developer-tools interface, without a visible window. These runs show that input, recording, analysis, the results page, the downloads and class sharing agree with one another; they say nothing about how the task *feels*.

## Running the browser tests yourself

```bash
npm run build
npm run e2e                                              # Chrome, sudden link
node e2e/full-session.mjs --link gradual --channel msedge
node e2e/full-session.mjs --link custom                  # builds a custom protocol on the instructor page first
```

With class sharing (two terminals):

```bash
npm run preview:class                                    # serves http://127.0.0.1:8788/ with a local D1
node e2e/full-session.mjs --link sudden --url http://127.0.0.1:8788/ --class TEST1
```

Screenshots, the downloaded files and `report.json` go to `e2e/output/`. Add `--headed` to watch; a visible window captures your real mouse while it has focus.

## Human check with a physical mouse

On an ordinary laptop with an ordinary mouse, in Chrome or Edge, at the deployed address:

- [ ] **Start** hides the pointer and shows the white dot, moving at about your normal pointer speed.
- [ ] Holding the dot in the center lights a target; moving onto it and holding still makes it flash, then the dot jumps back.
- [ ] On the two hidden-dot practice reaches, reaching out to the target's distance and holding still registers the reach.
- [ ] No text appears during the task (only the progress bar); **Esc** pauses, **Resume** continues.
- [ ] Partway through, the dot goes off to one side (sudden) or drifts slowly (gradual), with nothing announcing it.
- [ ] The results page reads in a minute or two, and its chart matches what you felt.
- [ ] A full session fits your slot (about 10–15 minutes), and all three downloads save.
- [ ] In the downloaded CSV, few quick, natural reaches are flagged `tooSlow`. If most are, the 500 ms limit is too strict for your mouse; adjust `maxMovementMs` in a new preset version ([PRESETS.md](PRESETS.md)).
- [ ] With class sharing set up: create a test section on the instructor page, share to it, see the curve within 15 seconds, then delete the test data.
