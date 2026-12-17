# Preset definitions

Every protocol value lives in [`src/core/presets.ts`](../src/core/presets.ts). The trial list for a session is produced from a preset and a seed by [`src/core/schedule.ts`](../src/core/schedule.ts). Custom protocols are built from instructor settings by [`src/core/custom.ts`](../src/core/custom.ts).

## Presets the app runs (v5)

| Preset id | Kind | Link | Reaches | Targets |
|---|---|---|---|---|
| `rotation-sudden-45-v5` | canonical | `?c=k7m2` | 80 | 8 |
| `rotation-gradual-45-v5` | canonical | `?c=p4x9` | 80 | 8 |
| `rotation-quickdemo-45-v5` | demo | `?c=demo` | 40 | 8 |
| `rotation-<…>-custom…-v5` | custom | `?x=<4 characters>` | 40, 80 or 120 | 8 |

A visitor who opens the site with no code is assigned 50/50 at random between the two canonical presets. The Quick Demo and custom protocols are never assigned at random. Only the two canonical presets are drawn together on the class view; every other preset gets a view of its own and is never pooled with them.

## Versions

| Version | What changed | Status |
|---|---|---|
| **v5** | Same trial rules as v4; new **structure**, following the course instructor's feedback: the cursor is **shown in training and in the aftereffect block** (textbook washout); catch trials are **no-feedback probes** (cursor hidden for that one reach, rotation off) placed while the rotation is at full size; lengths of **40 / 80 / 120** reaches (80 is the standard); the gradual rotation ramps over **40** of the 48 perturbation reaches, about 1° per reach, so that it goes unnoticed; and **no text at all during the task** (the speed limit is only flagged in the data). | **Current** |
| v4 | As v3, plus **pin at the center**: between reaches the dot stays on the center whatever the mouse does, and the next target appears once the mouse has been still for 0.4 s (less than 3 units of movement). 40 reaches; cursor hidden in training and aftereffect; catch trials showed the unrotated cursor; gradual ramp over 8 reaches. | Retired |
| v3 | As v2, plus a **speed instruction**: students are asked for one quick, smooth movement per reach, and a reach whose movement (onset → arrival) takes longer than 500 ms is followed by "Too slow". The reach still counts. Between reaches the dot moved freely and had to be kept inside the center ring. | Retired |
| v2 | Reach onto the target and **hold** there for 400 ms until it registers; the cursor then jumps back to the center. No speed instruction. | Retired |
| v1 | A reach ended the instant the hand crossed the target distance; the cursor was then steered back to the center by hand. | Retired |

**Why v5.** Feedback from the course instructor after trying v4: plot the deviation of the *displayed* cursor, as textbooks do; show the cursor during the aftereffect reaches; allow enough reaches to adapt fully; and introduce the gradual rotation slowly enough not to be noticed (v4's 6.4° steps were noticeable). With the cursor visible everywhere, a catch trial that simply switched the rotation off would make the dot jump 45° the other way and reveal the rotation, especially in the gradual version, so v5 catch trials hide the cursor for that reach instead.

**Why v4.** After the dot jumped back to the center, people habitually pulled the mouse back too, or repositioned it, which pushed the dot out of the center ring. Now the dot cannot be pushed out, and the target waits until the hand is still.

**Why v3.** Pilot sessions under v2 showed students reaching slowly. A slow reach leaves time to steer the cursor back while moving, which hides changes in aim. The speed note nudges students to move quickly without discarding anything; the saved data marks each slow reach (`tooSlow`).

The retired v4 presets stay in `presets.ts` (`RETIRED_PRESETS`) because shared class data uses their ids; v1–v3 were removed, since every data file carries its own copy of the preset it was recorded with. The app never runs or assigns retired presets, and their ids are never reused. Sessions shared under v4 stay in the class database and appear on the class view as a separate protocol, never averaged with v5.

## Standard structure (both canonical presets, 80 reaches)

| Block (never announced) | Session trials | Reaches | Cursor during the outward reach | Cursor rotation |
|---|---|---|---|---|
| Training (baseline) | 1–16 | 16 | visible | 0° |
| Perturbation | 17–64 | 48 slots, 46 rotated | visible | per preset (below) |
| Catch probes | 59 and 63 (perturbation slots 43 and 47) | 2 of the 48 slots | **hidden** | 0° |
| Aftereffect (washout) | 65–80 | 16 | visible | 0° |

**Targets.** Eight targets at 0°, 45°, …, 315° (counterclockwise from screen-right), 240 workspace units from the start. Each block is built from shuffled sets of all eight targets, so every direction appears equally often in each block. The same direction is never presented twice in a row. The order is fully determined by the session's seed, which is saved with the data.

**The two canonical presets differ only in the perturbation schedule.** A test fails if any other value differs between them.

### `rotation-sudden-45-v5`

+45° on every non-catch perturbation reach, starting on the first.

### `rotation-gradual-45-v5`

The rotation grows linearly from 0° on the first rotated reach to 45° on the 40th: 39 equal steps of 45°/39 ≈ 1.15°. The remaining 6 rotated reaches hold 45°, with the two catch probes among them. (Reach 1 = 0° and reach 40 = 45° exactly.)

**Ramp counter.** Only a non-catch reach advances the ramp. A catch trial applies 0° and leaves the counter untouched, so the ramp resumes exactly where it left off. In every v5 length the probes come after the ramp has finished.

### `rotation-quickdemo-45-v5`

The Quick length (8 training, 24 perturbation with probes at slots 21 and 23 = session trials 29 and 31, 8 aftereffect, eight targets) with a sudden +45° rotation. It is labelled "Quick Demo" on the start and results pages and is not pooled with the 80-reach standard versions.

## Custom protocols (instructor panel)

The instructor page (`/instructor`) builds a protocol from five settings and encodes them in an opaque 4-character link code (`?x=…`):

| Setting | Options | Default |
|---|---|---|
| Schedule | sudden, gradual | sudden |
| Rotation | 15°, 30°, 45°, 60° | 45° |
| Length | Quick: 40 reaches (8 / 24 / 8, probes at slots 21 and 23) · Standard: 80 reaches as above · Extended: 120 reaches (16 / 80 / 24, probes at slots 66, 72 and 78) | Standard |
| Aftereffect cursor | hidden, visible | visible |
| Catch trials | on, off | on |

A gradual ramp spans 20 rotated reaches at Quick length, 40 at Standard and 60 at Extended (about 1° per reach at Standard and Extended). Custom protocols use the same geometry, timing (including the speed instruction) and analysis criteria as the canonical presets.

**Canonical protection.** Settings that match a canonical preset exactly *are* that preset: the panel offers its usual link and id. Any other combination gets an id that names its settings, for example `rotation-sudden-30-custom-v5` or `rotation-gradual-60-custom-extended-aehidden-nocatch-v5`, and is never pooled with canonical data. A custom link made before v5 (`?x=…`) keeps its settings but now runs with the v5 lengths and rules.

**Duration estimate** on the panel: reaches × 4 s + 90 s (instructions and practice) + 30 s (questions): about 5, 7 and 10 minutes. It is deliberately generous; in pilot sessions a reach took about 2.7 s.
## Values shared by all current presets

| Group | Value | Setting |
|---|---|---|
| Geometry | Target distance | 240 wu |
| | Target radius (the visible cursor must rest inside it) | 18 wu |
| | Arrival radius (near edge of the target; every metric stops here) | 222 wu |
| | Start-circle radius (cursor center must be inside) | 14 wu |
| | Cursor dot radius | 6 wu |
| | Workspace half-width | 282 wu |
| | Input gain | 1 wu per CSS pixel of reported mouse movement |
| Timing | Centered hold before the target appears | 400 ms |
| | Hold on the target for the reach to register | 400 ms |
| | Speed limit: a movement (onset → arrival) longer than this is flagged `tooSlow` (v3–v4 showed "Too slow"; v5 shows nothing) | 500 ms |
| | Stillness before the next target: net mouse movement allowed during the 400 ms wait | 3 wu |
| | Time allowed for a reach to register, from target onset | 6000 ms |
| | Pause after each reach (the target pulses), before the cursor jumps home | 300 ms |
| Criteria | Movement onset | hand reaches 5% of the target distance |
| | Initial direction measured at | 25% of the target distance |
| | Fewest reach samples for metrics | 4 |

"wu" = workspace unit: one CSS pixel on screen when the workspace is drawn at full size.

**Practice** (unrecorded, normal mapping): four reaches with the cursor visible, then two with it hidden. The speed note appears in practice too, so students learn the pace before anything is recorded.

## Sign convention

Positive angles are counterclockwise on screen. During the outward reach

```
cursor = start + R(θ) · (hand − start),     R(θ) = | cos θ  −sin θ |
                                                   | sin θ   cos θ |
```

so a +45° rotation turns the cursor's path 45° counterclockwise from the hand's path, and fully compensating means moving the hand 45° **clockwise** of the target (a hand direction error of −45°).

## Trial rules (v4 and v5)

- **Anchor at go.** When the target lights, the virtual hand and the cursor are both placed exactly on the start position. The rotation therefore always pivots about the center.
- **Hold to register.** With the cursor visible, the reach registers once the cursor has stayed inside the target circle for 400 ms; leaving it restarts the count. With the cursor hidden, the unseen hand only has to stay at least the arrival radius from the start, in **any** direction, for 400 ms. Direction is what hidden reaches measure (baseline bias, aftereffects), so it never decides whether they register.
- **Arrival.** Separately, the first moment the hand reaches the arrival radius (222 wu) is recorded. Every metric stops there; settling onto the target and the hold are recorded but not analysed.
- **Speed.** If the movement from onset to arrival took longer than 500 ms, the attempt is saved with `tooSlow: true`. In v5 nothing is shown to the student (no text appears during the task; the start page asks for reaches of about half a second); v3 and v4 showed "Too slow". The reach still has to register and still counts.
- **Jump home.** After the reach registers and the target pulses, the virtual hand and the cursor are placed back on the start. There is no return movement, so nothing rotated carries into the next trial and a hidden-cursor reach never reveals where it ended.
- **Pinned at the center.** Once the dot is in the center ring (after the jump home, or when the student brings it there before the first reach) it stays on the exact center: moving the mouse no longer moves it. The next target appears after 400 ms during which the mouse moved less than 3 units in total (net), so a resting hand's tremor does not count but a pull back or a repositioned mouse restarts the wait. These movements are saved (`samples.preReach`) and never analysed.
- **Time limit.** A reach that has not registered 6 s after the go cue times out and is not repeated. If the hand had arrived, its outward movement is still analysed.
- **Interruptions.** If the mouse is released (Esc) or the window loses focus during a reach, the partial reach is saved as an `interrupted` attempt and the same trial is presented again.

## Changing a protocol

A preset id is a promise: **never edit a released preset in place.** `src/core/presets.test.ts` holds a frozen snapshot of each released preset and fails if one changes.

1. In `src/core/presets.ts`, copy the presets you want to change and give the copies a new id and version (`…-v5`). Move the old ones to `RETIRED_PRESETS`.
2. Change the copies. For pacing, change `timing`; for a different ramp, change `perturbation`.
3. Put the new presets in `ALL_PRESETS` (and `CANONICAL_PRESETS`), and point the existing link codes in `LINK_CODES` (`src/core/assignment.ts`) at them. Links already handed out then lead to the new version; never reuse a code for a different condition.
4. Bump `CUSTOM_VERSION` in `src/core/custom.ts` if custom protocols should follow the new trial rules.
5. Add frozen snapshots for the new presets (and keep the old ones, now as retired) in `src/core/presets.test.ts`, then run `npm test`.

`validatePreset` rejects presets that cannot be balanced (trial counts that are not a multiple of the number of targets, catch slots out of range, a ramp longer than the number of rotated reaches) or whose timing is inconsistent (a target hold or speed limit no shorter than the time limit).
