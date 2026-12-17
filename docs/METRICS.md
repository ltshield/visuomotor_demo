# Metric definitions

All metrics are computed in [`src/core/analysis.ts`](../src/core/analysis.ts) from the recorded samples. The results page, the session JSON and the CSV files all show these same values.

## Conventions

| | |
|---|---|
| Coordinates | Workspace units (wu). Origin at the central start position, +x right, **+y up**. |
| Angles | Degrees. Target directions are measured counterclockwise from +x (screen-right). |
| Sign | **Positive = counterclockwise on screen**, for rotations and for every error. |
| Time | Milliseconds on the browser's monotonic clock (`performance.now()`), taken from each mouse event's own timestamp, not from animation frames. |
| Hand | The *virtual unperturbed hand position*: the running sum of mouse movements since the reach was anchored at the start. |
| Cursor | Where the dot was drawn: `start + R(θ) · (hand − start)`. Recorded only when the dot was visible. |

For every trial let

- **u** = unit vector from the start toward the target,
- **r** = position − start (of the hand, or of the cursor),
- **D** = target distance (240 wu),
- **A** = arrival radius (`crossing.radius` in the data): D − target radius = **222 wu** for every current preset, since they all require a hold on the target. For a preset without a hold (the retired v1 presets) A = D.

## Which part of the movement is analysed

Only the **outward reach**: from the go cue (target onset, when hand and cursor are anchored at the start) to **arrival**, the first moment the hand is A from the start.

A is the near edge of the target. A cursor resting anywhere inside the target circle has travelled at least that far, so every reach that registers has an arrival point. (The target's center would not do: someone who stops on the target falls short of its center about half the time.)

Arrival is found by linear interpolation between the two samples that bracket it, so the endpoint lies exactly on the circle of radius A and does not depend on how often the mouse reports. The first sample at or beyond A (`crossing.sampleIndex`) is replaced by that interpolated point.

Movement **before** the go cue is never included either: while the dot waits at the center (pinned there in v4), any mouse movement, such as pulling the mouse back after the previous reach or repositioning it, is saved in `samples.preReach` and ignored by every metric, and each reach is re-centered on the exact start position when the target appears.

What follows arrival is recorded but **never** included in these metrics: steering the cursor onto the target and holding it there until the reach registers (`settle` rows in the events CSV). So path length, endpoint error and movement duration do not depend on how long someone took to settle. The center hold before the go cue is not included either, and there is no return movement: after each reach the cursor jumps back to the center.

A reach that arrived but ran out of time before its hold registered (`outcome: timeout`, `holdCompleted: false`) is still valid and analysed: its outward movement is complete.

## Per-sample quantities

| Name | Formula | Meaning |
|---|---|---|
| Progress | `u · r = u_x·r_x + u_y·r_y` | Distance travelled along the straight line to the target. |
| Signed lateral deviation | `u_x·r_y − u_y·r_x` (2-D cross product) | Distance to the side of that line. Positive = counterclockwise (to the left when facing the target). |

## Per-trial metrics

Computed separately for the **hand** path and, when the cursor was visible, for the **cursor** path. "The path" is the outward path: go cue to arrival.

| Metric | Definition |
|---|---|
| **Initial direction error** (°) | `atan2(lateral, progress)` at the point where the path **first reaches 25% of D** (60 wu) from the start (interpolated). It reflects the planned movement, before most visual corrections can act. It is *not* the final error. |
| **Endpoint direction error** (°) | `atan2(lateral, progress)` at arrival (distance A from the start). |
| **Maximum absolute lateral deviation** (wu) | Largest distance of the path from the straight start→target line. |
| **Signed lateral deviation at maximum** (wu) | The signed value at that point; its sign tells which side. |
| **Mean absolute lateral deviation** (wu) | Mean of \|lateral deviation\| along the path, weighted by path length (trapezoid rule per segment). Being length-weighted, it describes the path's shape and is not affected by pauses or by the mouse's report rate. |
| **Mean signed lateral deviation** (wu) | The same average **keeping the sign** (`meanSignedLateralDeviation`, schema 2.1). This is the *whole-path error*: how far, on average along its length, the path ran to one side of the straight line. Deviations on opposite sides cancel, so an S-shaped path scores near 0 while its absolute mean does not. A straight path at angle *e* to the target line, out to radius *R*, scores R·sin(*e*)/2. |
| **Path length** (wu) | Sum of the distances between successive path points, start to arrival. |
| **Path efficiency** | Straight-line distance from start to arrival (A) ÷ path length. 1 = perfectly straight. |

Timing metrics (one per trial):

| Metric | Definition |
|---|---|
| **Movement onset** | The hand first reaches 5% of D (12 wu) from the start (interpolated). |
| **Reaction time** (ms) | Movement onset − go cue. |
| **Movement duration** (ms) | Arrival − movement onset. It does not include settling onto the target or the hold. |

The moment the reach registered (`times.holdCompletionMs`) is saved but is not a metric: it includes the settling and the 400 ms hold.

**Speed instruction (v3 presets).** The movement duration is also what the speed instruction judges. When it exceeds `timing.maxMovementMs` (500 ms), the attempt is saved with `tooSlow: true` (v3–v4 also showed "Too slow" until the next target lit; v5 shows nothing during the task). Nothing is excluded or changed: a slow reach is analysed like any other. The flag is there so that slow reaches can be examined or filtered, because a slow movement leaves time to steer the cursor back during the reach (see [Path error](#path-error-whole-path-error-of-what-the-participant-saw)). Reaction time is not judged: thinking before moving is allowed.

## Relationships worth knowing

- Rotation is rigid, so the cursor is always exactly as far from the start as the hand. Both reach the arrival radius at the same instant.
- For a straight reach, **cursor direction error = hand direction error + applied rotation**.
- With a +45° rotation, a hand aimed straight at the target gives a cursor error of +45°; a hand aimed 45° clockwise (−45°) puts the cursor on the target.
- The "full compensation" reference line on the results chart is `−(applied rotation)`: 0° in baseline, on catch trials and in the aftereffect block; −45° under the full rotation.

## When metrics are withheld

A trial's metrics are `null`, with a reason, rather than a misleading number:

| `invalidReason` | When |
|---|---|
| `timeout` | The time limit (`timing.reachTimeoutMs`, 6 s from the go cue) came before the hand **arrived** at A. A reach that arrived but did not complete its hold in time also has `outcome: timeout`, but it is valid and analysed; only `holdCompleted` is false. |
| `interrupted` | The mouse was released or the window lost focus during the reach. Its partial movement is never analysed, even if the hand had arrived. (The trial is then repeated; the repeat is the attempt that counts.) |
| `too-few-samples` | The outward reach, from the go-cue sample to the first sample at or beyond A, contains fewer than 4 samples (for example one enormous mouse jump), too few to describe a trajectory. |

The recorded samples of such attempts are still saved in the file. The session summary's `trialsTimedOut` counts only `timeout` here, that is, reaches that never arrived.

## What the student's results page shows

One measure: each reach's **path error** (next section), **as measured**: the displayed cursor's deviation from the straight line to the target, so the chart's 0 line is a straight path. No baseline is subtracted; this is the standard way to plot visuomotor adaptation. Each reach is a dot, and a **running average** (`runningAverage` in `src/ui/results/model.ts`) shows the trend through the scatter:

- centred, over up to 5 reaches: the reach itself and two on each side;
- computed **within each phase only**, so it never blends the end of one phase into the start of the next; windows are cut short at phase edges;
- **catch trials are left out** of every window, since they are deliberately different reaches; the average is still drawn at a catch trial's position, from its neighbours;
- reaches without a value are skipped, and a window with fewer than two values gives no average.

Every file also carries a descriptive `summary` of the participant's own initial direction errors (baseline, first and last rotated reaches, catch trials, aftereffect; see EXPORT_SCHEMA.md). No data from other people is shown on the results page.

## Path error (whole-path error of what the participant saw)

The results page and the class view show a **path error** for every reach: the **displayed cursor's** mean signed lateral deviation from the straight line to the target, as a **percentage of D**. On a reach made with the cursor hidden (in v5, only the catch probes) the rotation was 0°, so the cursor would have followed the hand exactly, and the hand's value is used.

Why the cursor and not the hand: once someone has adapted, their **hand** path is meant to run off to the side of the straight line (that is what cancels the rotation). A hand-path "error" would score good adaptation as a large error. The cursor path is the error the participant saw and learned from.

How it differs from the initial direction error (saved in every file and in the class data, but not drawn):

- The **initial direction** is measured a quarter of the way out, before most corrections can act: it shows the participant's *aim*.
- The **path error** covers the whole outward reach, so it also includes **steering** during the movement. Slow movements leave time to steer, which is why students are asked for quick reaches.

Expected shape: about 0% in training; a jump in the rotation direction (positive for a +45° rotation) when the rotation appears; a decline as the participant compensates; and negative values on the catch probes and the first aftereffect reaches if compensation carries over, washing out quickly with the cursor visible.