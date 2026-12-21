# Visuomotor Learning Lab

**Try it:** [visuomotor-lab.pages.dev/?c=demo](https://visuomotor-lab.pages.dev/?c=demo) (40-reach demo, kept apart from class data; desktop Chrome or Edge and a physical mouse, about five minutes)

A browser activity for an undergraduate neuromechanics course (about 5 minutes for the 40-reach version, 5–10 for the standard 80). Students make quick mouse reaches from a center ring to a target and hold the dot there. Partway through, without announcement, the cursor's motion is rotated 45° relative to the hand. Afterwards the page reveals what happened and shows each student their own trajectories and errors. Optionally, students add an anonymous summary to a class view on the projector.

- **Students:** open a link, press Start, do a short mouse task, read their results, and (if asked) share an anonymous summary with the class.
- **Instructors:** the instructor page (`/instructor`) gives the general link (random assignment), direct links to each condition, custom protocols, and a class view for the projector.
- **No accounts.** Movements are recorded in the browser tab and can be downloaded as JSON and CSV. The only thing that ever leaves the browser is the anonymous class summary a student chooses to share (Cloudflare Pages Functions + D1; optional, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

> **Status.** 543 unit tests pass, and complete simulated sessions pass in real Chrome, including creating a section code and sharing to a local Cloudflare D1 database. The v2 protocol was piloted with real participants, and v4 was reviewed by the course instructor and used for a live class demo (24 anonymous sessions shared). The current **v5** protocol (80 reaches, cursor shown in training and aftereffect, no-feedback catch probes, a slow gradual ramp, raw mouse input) was rebuilt from the instructor's review and has been run end to end with a physical mouse, sudden and gradual, with the applied rotation re-checked sample by sample in the saved files. It has not yet been run with a full class ([docs/TESTING.md](docs/TESTING.md) has a checklist).

## Start here

| If you are… | Read |
|---|---|
| the professor | [docs/PROFESSOR_QUICKSTART.md](docs/PROFESSOR_QUICKSTART.md) (one page) |
| deploying the site, or setting up class sharing | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| analysing downloaded data | [docs/METRICS.md](docs/METRICS.md), [docs/EXPORT_SCHEMA.md](docs/EXPORT_SCHEMA.md) |
| changing a protocol | [docs/PRESETS.md](docs/PRESETS.md) |
| checking what was tested | [docs/TESTING.md](docs/TESTING.md) |

## Run it locally

Requires Node 22.12 or newer. The activity itself needs desktop Chrome or Edge and a physical mouse.

```bash
npm install
npm run dev          # development server at http://localhost:5173/
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server with live reload (no class sharing) |
| `npm test` | Unit tests (Vitest), including the class-data API against a real SQLite database |
| `npm run typecheck` | Strict TypeScript check |
| `npm run build` | Type-check, then build the static site into `dist/` |
| `npm run preview` | Serve the built site at http://localhost:4173/ (no class sharing) |
| `npm run preview:class` | Build, then serve the site **with** class sharing and a local D1 database at http://127.0.0.1:8788/ (Cloudflare's own local runtime, fetched on first use) |
| `npm run e2e` | Complete simulated session in installed Chrome (build first) |
| `npm run verify` | Type-check, unit tests, build and browser run, in order |

## The activity

**Flow:** Welcome → Practice and Experiment → three optional questions → Results (with optional class sharing). Separate pages: the instructor page (`/instructor`) and the class view (`/class/<CODE>`).

**Each reach:** the dot waits pinned at the center (moving the mouse cannot push it away) until the mouse has been still for 0.4 s; a target lights; make one quick, smooth movement to it and hold the dot inside it for 400 ms until it flashes; the dot jumps back to the center and stays there for the next reach. No text appears while reaching; a movement that takes longer than 500 ms is silently flagged as too slow in the data (it still counts). With the cursor hidden, the hand only has to stay at the target's distance, in any direction.

**Two standard conditions**, identical except for how the rotation is introduced:

| Preset id | Link | Rotation during the 46 rotated reaches |
|---|---|---|
| `rotation-sudden-45-v5` | `?c=k7m2` | +45° from the first one |
| `rotation-gradual-45-v5` | `?c=p4x9` | 0° → 45° over 40 reaches (about 1.15° per reach), then 45° |

Both run 16 training reaches, 48 perturbation slots and 16 aftereffect reaches, with the cursor visible throughout except on two unannounced **no-feedback catch probes** (perturbation slots 43 and 47: cursor hidden, rotation off for that reach). A link with no code assigns one of the two at random. `?c=demo` runs a clearly labelled 40-reach Quick Demo, and the instructor page builds custom protocols (`?x=…`: rotation 15–60°, 40/80/120 reaches, aftereffect cursor, catch trials) that are never pooled with the standard versions. The condition is never shown to the student before the results page. Details: [docs/PRESETS.md](docs/PRESETS.md).

**Sign convention.** Coordinates are y-up; positive angles are counterclockwise on screen. During the outward reach, `cursor = start + R(θ) · (hand − start)`. Fully compensating for +45° means a hand direction error of −45°.

**Results page (kept short on purpose).** The reveal in one sentence; then **one chart**: how far the displayed cursor's whole path strayed from a straight line on each reach (path error, no baseline subtracted; vertical axis "Deviation of displayed cursor from straight line"), one dot per reach with a running average over 5 reaches (restarting in each phase, catch trials left out), and the task's three phases numbered on it; then one card per phase, **1 Training (baseline) · 2 Perturbation · 3 Aftereffect**, saying what happened, what to look for and why; a one-line note on conscious strategy versus implicit recalibration; downloads; and the optional class share. Only the participant's own data is shown.

A longer analysis page (tables, path overlays, a single-reach inspector, a full debrief) was removed to keep the code lean; it can be restored from the git tag `archive/detailed-results`.

**Class views** (for the projector). `/class/ALL` (or just `/class`) shows everyone who has shared; `/class/<CODE>` shows one section, i.e. the students who also typed that section code (optional when sharing; only codes created on the instructor page are accepted). Each session is stored once, so a student in a section appears in both views without being counted twice. One thin line per student, the mean and ±1 SD for each version, catch trials marked, all as path error, refreshing every 15 seconds. Descriptive only, and anonymous by design.

## How the code is organised

Protocol, trial logic, recording and analysis are plain TypeScript with no browser dependencies, so they are tested without a browser. The user interface is a thin layer on top.

```
src/
  core/                 DOM-free logic (all unit tested)
    geometry.ts         coordinates, rotation matrix, cursor transformation
    presets.ts          THE protocol configuration; versioned presets (v5 current, v4 retired)
    custom.ts           custom protocols from instructor settings; opaque link codes
    schedule.ts         preset + seed → balanced trial list; gradual ramp
    assignment.ts       random 50/50 assignment, link codes
    engine.ts           trial state machine and movement recorder (hold, arrival, speed, jump home)
    practice.ts         the unrecorded warm-up
    analysis.ts         metrics (initial direction, path error, path measures, timing)
    record.ts           the saved session record (export schema 2.5.0)
    export.ts           JSON and CSV serialisation
    classWire.ts        class-sharing wire format and its validation (shared with the server)
    classShare.ts       builds the anonymous class summary from a session
    session.ts  rng.ts
  server/
    classApi.ts         the class-data API: POST /api/submit, GET /api/class/<code>, POST /api/classes (D1)
    schema.ts           the D1 schema as the API runs it (= db/schema.sql)
  input/pointerLock.ts  relative mouse input through the Pointer Lock API (raw, unaccelerated where the browser allows)
  ui/
    Welcome.tsx  TaskScreen.tsx  Reflection.tsx  Instructor.tsx  route.ts  sound.ts  classClient.ts
    results/            results page, its chart (Recharts), the phase cards, ShareWithClass
    class/              the class view and its aggregation model
functions/api/          Cloudflare Pages Functions routes (thin wrappers around src/server)
db/schema.sql           the class database schema
e2e/                    complete sessions in a real browser with a simulated participant
docs/                   guides and reference
```

Four rules in `engine.ts` keep the perturbation honest: the hand and cursor are anchored to the center when the target appears; arrival is judged on the *hand's* distance from the start; nothing hidden decides whether a hidden-cursor reach registers; and after each reach the hand and cursor jump back to the center, so there is no return movement and nothing rotated carries over.

**Changing a protocol:** never edit a released preset. Add a new versioned one ([docs/PRESETS.md](docs/PRESETS.md)); a test fails if a released preset changes.

## Built with

React, TypeScript and Vite; Recharts for the charts; SVG for the task workspace; Cloudflare Pages Functions and D1 for the optional class sharing; Vitest (with Node's built-in SQLite standing in for D1) for unit tests; `playwright-core` (driving the installed Chrome or Edge) for the browser runs.

Developer option: adding `seed=<integer>` to the address (for example `?c=k7m2&seed=42`) fixes the target order, which is useful for testing and demonstrations.

## Limitations and next steps

**Limitations**
- **v5 has not yet been run with a full class.** It has been run end to end with a physical mouse; before a class, do one session on the classroom computers ([docs/TESTING.md](docs/TESTING.md) has a checklist) and check how many reaches the 500 ms speed limit flags in the CSV.
- **Teaching defaults, not a research design.** Single students are noisy (mouse reaches vary by about ±15° even without a rotation); the class mean is much clearer. Strategy and implicit learning are not separated beyond the one reflection question.
- **Small, device-dependent movements.** Reaches are about 240 units of mouse travel. The task asks the browser for raw, unaccelerated movement (Chrome and Edge grant it on Windows, macOS and ChromeOS; each saved session records whether it did), so pointer acceleration no longer bends the mapping, but the physical distance still depends on the mouse's resolution and the computer's settings. Direction, which the metrics use, does not.
- **Desktop Chrome and Edge only;** touch devices are not supported and trackpads give noisy data. The task needs vision and fine mouse control.
- **Full results live only in the open tab** unless downloaded, and a downloaded file cannot be reopened in the app.
- **Class sharing is deliberately simple:** anyone who knows a section code can share to it or view it; deleting data is a dashboard or command-line step ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)); 500 sessions per code; only a student's first run can be shared. The class view is descriptive only.

**Possible next steps:** an instructor setting for the gradual ramp's speed; probe reaches to untrained directions to test generalization; open a saved session file on the results page; a CSV download and a delete button on the class view; keep results across an accidental reload; run `npm run verify` on every push (continuous integration); Firefox and Safari checks. Larger, not started: explicit-strategy measures (aiming reports) and other perturbations (gain change, mirror reversal), which the preset and schedule code are separated to allow.

## License

[MIT](LICENSE). You are free to use, adapt and share it, including in your own courses, with the copyright notice kept.
