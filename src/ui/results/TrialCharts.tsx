/**
 * TrialCharts.tsx — the per-trial charts, which share one x axis (trial
 * number) and the same shaded blocks so they can be read one above the other:
 *
 *   DeviationChart       the simple page's one chart: whole-path error relative to
 *                        the participant's own baseline, in numbered phases
 *   RotationTimeline     what the software did: cursor rotation on every trial
 *   DirectionErrorChart  what the participant did: initial direction on every trial
 *   PathErrorChart       what the participant saw: whole-path error of the cursor
 *
 * Both are single-axis charts (never two y-scales in one plot). Catch trials
 * are marked three ways — colour, a diamond, and the word "catch" — so they
 * stand out without relying on colour alone. Trials without a valid value are
 * left as gaps rather than interpolated.
 *
 * Key exports: `DeviationChart`, `RotationTimeline`, `DirectionErrorChart`, `PathErrorChart`.
 */

import { useMemo, type Key, type ReactElement } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDeg, formatSignedDeg, formatSignedPct } from '../presetText';
import { AXIS_TICK, ChartCard, SeriesDot, TooltipCard, VIZ, type LegendItem } from './chartTheme';
import { METRIC_INFO } from './InfoNote';
import {
  RUNNING_AVERAGE_HALF_WIDTH,
  describeDirection,
  initialErrorFor,
  type DeviationSeries,
  type PathKind,
  type PhaseBand,
  type TrialPoint,
} from './model';

/** Hovering one chart moves the crosshair on the other. */
const SYNC_ID = 'per-trial';

const PLOT_MARGIN = { top: 42, right: 18, bottom: 22, left: 6 };
const Y_AXIS_WIDTH = 58;

function trialTicks(trialCount: number): number[] {
  const step = trialCount <= 20 ? 4 : 5;
  const ticks = [1];
  for (let t = step; t <= trialCount; t += step) ticks.push(t);
  return ticks;
}

/** Block name and cursor visibility, written in the margin above each shaded block. */
function bandLabel(band: PhaseBand) {
  return ({ viewBox }: { viewBox?: { x?: number; y?: number; width?: number } }): ReactElement => {
    const x = (viewBox?.x ?? 0) + (viewBox?.width ?? 0) / 2;
    const y = viewBox?.y ?? 0;
    return (
      <g>
        <text x={x} y={y - 22} textAnchor="middle" fontSize={12} fontWeight={600} fill={VIZ.ink2}>
          {band.label}
        </text>
        <text x={x} y={y - 8} textAnchor="middle" fontSize={11} fill={VIZ.muted}>
          {band.note}
        </text>
      </g>
    );
  };
}

/** Shaded/labelled blocks and the hairlines between them. Returned as an array so Recharts sees its own components. */
function renderBands(bands: PhaseBand[]): ReactElement[] {
  const items: ReactElement[] = [];
  bands.forEach((band, i) => {
    items.push(
      <ReferenceArea
        key={`band-${band.phase}`}
        x1={band.firstTrial - 0.5}
        x2={band.lastTrial + 0.5}
        fill={band.phase === 'adaptation' ? VIZ.band : VIZ.surface}
        fillOpacity={band.phase === 'adaptation' ? 1 : 0}
        stroke="none"
        label={bandLabel(band)}
      />,
    );
    if (i > 0) {
      items.push(<ReferenceLine key={`edge-${band.phase}`} x={band.firstTrial - 0.5} stroke={VIZ.axis} strokeWidth={1} />);
    }
  });
  return items;
}

interface DotProps {
  key?: Key | null;
  cx?: number | null;
  cy?: number | null;
  payload?: { isCatch: boolean };
}

/** Marker renderer. `labelSide` places the word "catch" above or below a catch-trial diamond. */
function makeDot(active: boolean, labelSide: (payload: { isCatch: boolean }) => 'above' | 'below') {
  return (props: DotProps): ReactElement => {
    const { key, cx, cy, payload } = props;
    if (typeof cx !== 'number' || typeof cy !== 'number' || Number.isNaN(cy) || !payload) return <g key={key} />;
    const above = labelSide(payload) === 'above';
    return (
      <g key={key}>
        <SeriesDot cx={cx} cy={cy} isCatch={payload.isCatch} active={active} />
        {payload.isCatch && !active && (
          // The halo (a stroke in the block's background colour, painted first)
          // keeps the word readable where lines pass behind it.
          <text
            x={cx}
            y={above ? cy - 12 : cy + 21}
            textAnchor="middle"
            fontSize={11}
            fontWeight={600}
            fill={VIZ.ink2}
            stroke={VIZ.band}
            strokeWidth={4}
            strokeLinejoin="round"
            paintOrder="stroke"
          >
            catch
          </text>
        )}
      </g>
    );
  };
}

/** "33.4° clockwise of the target at 180°", or "Straight at the target at 180°". */
function relativeToTarget(errorDeg: number, targetAngleDeg: number): string {
  const words = describeDirection(errorDeg);
  return `${words === '0°' ? 'Straight at' : `${words} of`} the target at ${formatDeg(targetAngleDeg)}`;
}

function blockName(point: TrialPoint, bands: PhaseBand[]): string {
  if (point.isCatch) return 'catch trial (rotation switched off)';
  return bands.find((b) => b.phase === point.phase)?.label.toLowerCase() ?? point.phase;
}

// ---------------------------------------------------------------------------
// Reveal timeline
// ---------------------------------------------------------------------------

interface TimelineProps {
  points: TrialPoint[];
  bands: PhaseBand[];
}

export function RotationTimeline({ points, bands }: TimelineProps) {
  const rows = useMemo(
    () => points.map((p) => ({ trial: p.trialNumber, rotation: p.rotationDeg, isCatch: p.isCatch, point: p })),
    [points],
  );
  const maxRotation = Math.max(15, ...points.map((p) => p.rotationDeg));
  const yMax = Math.ceil(maxRotation / 15) * 15;
  const yTicks = Array.from({ length: yMax / 15 + 1 }, (_, i) => i * 15);
  const hasCatch = points.some((p) => p.isCatch);

  const legend: LegendItem[] = [{ key: 'dot', color: VIZ.move, label: 'One reach: the rotation applied to the cursor' }];
  if (hasCatch) {
    legend.push({ key: 'diamond', color: VIZ.catchTrial, label: 'Catch trial: rotation switched off for a single reach' });
  }

  return (
    <ChartCard
      title="What the software did: cursor rotation on every reach"
      intro="Each point is one outward reach. Its height is how far the cursor’s motion was rotated counterclockwise from your hand’s motion on that reach. Nothing on screen announced any of these changes."
      legend={legend}
    >
      <div className="viz-plot" style={{ height: 230 }} role="img" aria-label="Cursor rotation applied on each trial">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={PLOT_MARGIN} syncId={SYNC_ID}>
            {renderBands(bands)}
            <CartesianGrid vertical={false} stroke={VIZ.grid} />
            <XAxis
              dataKey="trial"
              type="number"
              domain={[0.5, points.length + 0.5]}
              ticks={trialTicks(points.length)}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={{ stroke: VIZ.axis }}
              label={{ value: 'Trial', position: 'insideBottom', offset: -12, fill: VIZ.ink2, fontSize: 12 }}
            />
            <YAxis
              domain={[0, yMax]}
              ticks={yTicks}
              tickFormatter={(v: number) => `${v}°`}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={Y_AXIS_WIDTH}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: VIZ.muted, strokeWidth: 1 }}
              content={({ active, payload }) => {
                const point: TrialPoint | undefined = active ? payload?.[0]?.payload?.point : undefined;
                if (!point) return null;
                return (
                  <TooltipCard
                    heading={`Trial ${point.trialNumber} · ${blockName(point, bands)}`}
                    rows={[
                      {
                        value: formatSignedDeg(point.rotationDeg, 2),
                        label: 'cursor rotation',
                        color: point.isCatch ? VIZ.catchTrial : VIZ.move,
                      },
                    ]}
                    note={point.cursorShown ? 'Cursor visible during the reach' : 'Cursor hidden during the reach'}
                  />
                );
              }}
            />
            {/* A step line: the rotation is a setting that holds for a whole reach, not a quantity that slides between reaches. */}
            <Line
              dataKey="rotation"
              type="step"
              stroke={VIZ.move}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              isAnimationActive={false}
              dot={makeDot(false, () => 'above')}
              activeDot={makeDot(true, () => 'above')}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// Initial direction error by trial
// ---------------------------------------------------------------------------

interface DirectionErrorProps {
  points: TrialPoint[];
  bands: PhaseBand[];
  kind: PathKind;
  onSelectTrial: (trialNumber: number) => void;
}

export function DirectionErrorChart({ points, bands, kind, onSelectTrial }: DirectionErrorProps) {
  const rows = useMemo(
    () =>
      points.map((p) => ({
        trial: p.trialNumber,
        value: initialErrorFor(p, kind),
        // Only the hand has a "compensation" reference; for the cursor the goal is simply 0°.
        reference: kind === 'hand' ? p.compensationDeg : null,
        isCatch: p.isCatch,
        point: p,
      })),
    [points, kind],
  );

  // Round the y range outward to multiples of 15°, always including 0 and the
  // reference, with a little headroom so no line runs along the plot's edge.
  const plotted = rows.flatMap((r) => [r.value, r.reference]).filter((v): v is number => v !== null);
  const yMin = Math.max(-180, Math.floor((Math.min(0, ...plotted) - 6) / 15) * 15);
  const yMax = Math.min(180, Math.ceil((Math.max(0, ...plotted) + 6) / 15) * 15);
  const yStep = yMax - yMin > 150 ? 30 : 15;
  const yTicks: number[] = [];
  for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax; v += yStep) yTicks.push(v);

  const invalid = points.filter((p) => !p.valid);
  const subject = kind === 'hand' ? 'hand' : 'cursor';

  const legend: LegendItem[] = [
    { key: 'dot', color: VIZ.move, label: `Your ${subject}’s initial direction on one reach` },
  ];
  if (points.some((p) => p.isCatch)) {
    legend.push({ key: 'diamond', color: VIZ.catchTrial, label: 'Catch trial (rotation off)' });
  }
  if (kind === 'hand') {
    legend.push({
      key: 'line',
      color: VIZ.context,
      label: 'Hand direction that would have sent the cursor straight to the target',
    });
  }

  return (
    <ChartCard
      id="direction-error-chart"
      title={`What you did: initial ${subject} direction on every reach`}
      intro={
        kind === 'hand' ? (
          <>
            The direction your hand set off in, measured a quarter of the way to the target, before you could correct
            much. <strong>0° means straight at the target</strong>; negative values are clockwise of it. The gray line
            is where your hand would have had to aim for the cursor to go straight to the target. Click a point to
            inspect that reach.
          </>
        ) : (
          <>
            The direction the <em>displayed cursor</em> set off in, a quarter of the way to the target.{' '}
            <strong>0° means straight at the target.</strong> There is nothing to plot where the cursor was hidden.
            Click a point to inspect that reach.
          </>
        )
      }
      info={points.some((p) => p.isCatch) ? [METRIC_INFO.initialDirection, METRIC_INFO.catchTrial] : [METRIC_INFO.initialDirection]}
      legend={legend}
      footnote={
        invalid.length > 0
          ? `No value is plotted for ${invalid
              .map((p) => `trial ${p.trialNumber} (${p.invalidReason === 'timeout' ? 'timed out' : p.invalidReason})`)
              .join(', ')}.`
          : undefined
      }
    >
      <div
        className="viz-plot is-clickable"
        style={{ height: 360 }}
        role="img"
        aria-label={`Initial ${subject} direction error on each trial`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={rows}
            margin={PLOT_MARGIN}
            syncId={SYNC_ID}
            onClick={(state) => {
              const index = Number(state?.activeTooltipIndex);
              if (Number.isInteger(index) && rows[index]) onSelectTrial(rows[index].trial);
            }}
          >
            {renderBands(bands)}
            <CartesianGrid vertical={false} stroke={VIZ.grid} />
            <XAxis
              dataKey="trial"
              type="number"
              domain={[0.5, points.length + 0.5]}
              ticks={trialTicks(points.length)}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={{ stroke: VIZ.axis }}
              label={{ value: 'Trial', position: 'insideBottom', offset: -12, fill: VIZ.ink2, fontSize: 12 }}
            />
            <YAxis
              domain={[yMin, yMax]}
              ticks={yTicks}
              tickFormatter={(v: number) => `${v}°`}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={Y_AXIS_WIDTH}
              label={{
                value: '← clockwise   ·   counterclockwise →',
                angle: -90,
                position: 'insideLeft',
                offset: 4,
                style: { textAnchor: 'middle', fill: VIZ.ink2, fontSize: 12, whiteSpace: 'pre' },
              }}
            />
            {/* The target direction: the line everything is measured from. */}
            <ReferenceLine y={0} stroke={VIZ.muted} strokeWidth={1} />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: VIZ.muted, strokeWidth: 1 }}
              content={({ active, payload }) => {
                const point: TrialPoint | undefined = active ? payload?.[0]?.payload?.point : undefined;
                if (!point) return null;
                const value = initialErrorFor(point, kind);
                const tooltipRows = [];
                if (value !== null) {
                  tooltipRows.push({
                    value: formatSignedDeg(value),
                    label: `initial ${subject} direction`,
                    color: point.isCatch ? VIZ.catchTrial : VIZ.move,
                  });
                }
                tooltipRows.push({ value: formatSignedDeg(point.rotationDeg, 2), label: 'cursor rotation on this reach' });
                if (kind === 'hand') {
                  tooltipRows.push({
                    value: formatSignedDeg(point.compensationDeg, 2),
                    label: 'hand direction for a straight cursor',
                    color: VIZ.context,
                  });
                }
                const note =
                  value !== null
                    ? relativeToTarget(value, point.targetAngleDeg)
                    : !point.valid
                      ? `No value: this reach ${point.invalidReason === 'timeout' ? 'timed out' : `was not analysed (${point.invalidReason})`}.`
                      : 'No value: the cursor was hidden on this reach.';
                return (
                  <TooltipCard heading={`Trial ${point.trialNumber} · ${blockName(point, bands)}`} rows={tooltipRows} note={note} />
                );
              }}
            />
            {kind === 'hand' && (
              <Line
                dataKey="reference"
                type="step"
                stroke={VIZ.context}
                strokeWidth={1.5}
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            <Line
              dataKey="value"
              type="linear"
              stroke={VIZ.move}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              connectNulls={false}
              isAnimationActive={false}
              dot={makeDot(false, (p) => ((p as { value?: number | null }).value ?? 0) < 0 ? 'below' : 'above')}
              activeDot={makeDot(true, () => 'above')}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// Deviation from the participant's own baseline (the simple results page)
// ---------------------------------------------------------------------------

interface DeviationProps {
  points: TrialPoint[];
  /** The phase blocks, already labelled for this chart (numbered phase names). */
  bands: PhaseBand[];
  deviation: DeviationSeries;
}

/** The vertical axis's name, set to the left of the clockwise / counterclockwise key, one entry per line. */
export const DEVIATION_AXIS_TITLE = ['Deviation of displayed cursor from straight line', '(as a percentage of distance to target)'];

/**
 * A vertical axis title of several lines plus the clockwise / counterclockwise
 * key, read bottom to top, outermost line first. Recharts places it from the
 * axis's viewBox.
 */
function AxisTitle({ viewBox, lines }: { viewBox?: { x: number; y: number; height: number }; lines: string[] }) {
  if (!viewBox) return null;
  const all = [...lines, '← clockwise   ·   counterclockwise →'];
  const cy = viewBox.y + viewBox.height / 2;
  return (
    <g className="axis-title">
      {all.map((line, i) => {
        const x = viewBox.x + 10 + i * 15;
        const last = i === all.length - 1;
        return (
          <text
            key={line}
            x={x}
            y={cy}
            transform={`rotate(-90 ${x} ${cy})`}
            textAnchor="middle"
            dominantBaseline="middle"
            fill={VIZ.ink2}
            fontSize={last ? 12 : 11.5}
            fontWeight={i === 0 && !last ? 600 : 400}
            style={{ whiteSpace: 'pre' }}
          >
            {line}
          </text>
        );
      })}
    </g>
  );
}

/** Reaches in the running average's window, for the words on the chart. */
const AVERAGE_WINDOW = 2 * RUNNING_AVERAGE_HALF_WIDTH + 1;
const PHASES = ['baseline', 'adaptation', 'aftereffect'] as const;

/**
 * The one chart students see by default: each reach's whole-path error
 * relative to their own baseline average, so 0 is "your normal reach". It is
 * the cursor's path (the hand's while the cursor was hidden and unrotated),
 * because that is the error the student experienced.
 *
 * Each reach is a dot; a thick line in the same colour is the running average
 * (model.runningAverage), so the trend shows through the scatter. Same entity,
 * same hue: the mark type, dots versus line, tells them apart. The average has
 * one column per phase, so the line stops at a phase boundary rather than
 * sliding across it.
 */
export function DeviationChart({ points, bands, deviation }: DeviationProps) {
  const rows = useMemo(
    () =>
      points.map((p, i) => {
        const average = deviation.average[i];
        return {
          trial: p.trialNumber,
          value: deviation.values[i],
          average,
          avg_baseline: p.phase === 'baseline' ? average : null,
          avg_adaptation: p.phase === 'adaptation' ? average : null,
          avg_aftereffect: p.phase === 'aftereffect' ? average : null,
          isCatch: p.isCatch,
          point: p,
        };
      }),
    [points, deviation],
  );
  const plotted = rows.map((r) => r.value).filter((v): v is number => v !== null);
  if (plotted.length === 0) return null;

  // Round outward to multiples of 10%, always including 0, with a little headroom.
  const yMin = Math.floor((Math.min(0, ...plotted) - 3) / 10) * 10;
  const yMax = Math.ceil((Math.max(0, ...plotted) + 3) / 10) * 10;
  const yStep = yMax - yMin > 100 ? 20 : 10;
  const yTicks: number[] = [];
  for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax; v += yStep) yTicks.push(v);

  const relative = deviation.baselinePct !== null;
  const anyHidden = points.some((p) => !p.cursorShown);
  const legend: LegendItem[] = [
    { key: 'dot', color: VIZ.move, label: 'One reach' },
    { key: 'line', color: VIZ.move, label: `Running average of ${AVERAGE_WINDOW} reaches` },
  ];
  if (points.some((p) => p.isCatch)) {
    const hiddenCatch = points.some((p) => p.isCatch && !p.cursorShown);
    legend.push({ key: 'diamond', color: VIZ.catchTrial, label: hiddenCatch ? 'Catch trial (cursor hidden, rotation off)' : 'Catch trial (rotation secretly off)' });
  }

  return (
    <ChartCard
      id="deviation-chart"
      title={relative ? 'How far each reach strayed from your normal path' : 'How far the cursor strayed from a straight line on each reach'}
      intro={
        <>
          Each dot is one reach: how far the displayed cursor’s path ran to the side of the straight line to the target,{' '}
          {relative ? 'compared with your normal reaches (the 0 line)' : 'where 0 is a straight path'}, as a percentage
          of the distance to the target.{anyHidden && ' Where the cursor was hidden, the dot shows where it would have gone.'} Up is counterclockwise, the way the rotation pushed the cursor; down is
          clockwise. The thick line is your running average over {AVERAGE_WINDOW} reaches (catch trials left out),
          which shows the pattern through the scatter.
        </>
      }
      legend={legend}
      footnote="Each dot is a single quick movement, so expect some scatter: follow the running average rather than single dots. In a session this short some people show only a small effect, which is normal."
    >
      <div
        className="viz-plot"
        style={{ height: 420 }}
        role="img"
        aria-label={
          relative
            ? 'How far each reach strayed from your normal path, trial by trial, in three phases, with a running average'
            : 'Deviation of the displayed cursor from a straight line, trial by trial, in three phases, with a running average'
        }
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ ...PLOT_MARGIN, right: 124 }}>
            {renderBands(bands)}
            <CartesianGrid vertical={false} stroke={VIZ.grid} />
            <XAxis
              dataKey="trial"
              type="number"
              domain={[0.5, points.length + 0.5]}
              ticks={trialTicks(points.length)}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={{ stroke: VIZ.axis }}
              label={{ value: 'Trial', position: 'insideBottom', offset: -12, fill: VIZ.ink2, fontSize: 12 }}
            />
            <YAxis
              domain={[yMin, yMax]}
              ticks={yTicks}
              tickFormatter={(v: number) => `${v}%`}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={Y_AXIS_WIDTH + 34}
              label={(props: { viewBox?: { x: number; y: number; height: number } }) => (
                <AxisTitle viewBox={props.viewBox} lines={relative ? [] : DEVIATION_AXIS_TITLE} />
              )}
            />
            {/* The reference everything is measured from, named in the margin so it never sits on the data. */}
            <ReferenceLine
              y={0}
              stroke={VIZ.muted}
              strokeWidth={1.5}
              label={{ value: relative ? 'your normal reach' : 'a straight path', position: 'right', fill: VIZ.ink2, fontSize: 12, fontWeight: 600 }}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: VIZ.muted, strokeWidth: 1 }}
              content={({ active, payload }) => {
                const row = active ? (payload?.[0]?.payload as (typeof rows)[number] | undefined) : undefined;
                if (!row) return null;
                const { point, value } = row;
                // Block labels here read "2 · Perturbation"; the tooltip wants just the name.
                const label = bands.find((b) => b.phase === point.phase)?.label ?? point.phase;
                const phaseName = label.replace(/^\d+ · /, '');
                const tooltipRows = [];
                if (value !== null) {
                  tooltipRows.push({
                    value: formatSignedPct(value),
                    label: relative ? 'compared with your normal reach' : 'from a straight path',
                    color: point.isCatch ? VIZ.catchTrial : VIZ.move,
                  });
                }
                if (row.average !== null) {
                  tooltipRows.push({
                    value: formatSignedPct(row.average),
                    // Not "of 5 reaches": at the edges of a phase the window is shorter.
                    label: point.isCatch ? 'running average at this reach (catch trials left out)' : 'running average at this reach',
                  });
                }
                tooltipRows.push({ value: formatSignedDeg(point.rotationDeg, 2), label: 'cursor rotation on this reach' });
                const note =
                  value === null
                    ? 'No value: this reach could not be analysed.'
                    : point.cursorShown
                      ? 'Cursor visible during this reach.'
                      : 'Cursor hidden during this reach: this is where it would have gone.';
                return (
                  <TooltipCard
                    heading={`Trial ${point.trialNumber} · ${point.isCatch ? 'catch trial (rotation off)' : phaseName}`}
                    rows={tooltipRows}
                    note={note}
                  />
                );
              }}
            />
            {/* The running average, one line per phase, drawn first so the reach dots sit on top of it. */}
            {PHASES.map((phase) => (
              <Line
                key={`average-${phase}`}
                className="running-average"
                dataKey={`avg_${phase}`}
                type="linear"
                stroke={VIZ.move}
                strokeWidth={3}
                strokeLinejoin="round"
                strokeLinecap="round"
                dot={false}
                activeDot={false}
                connectNulls
                isAnimationActive={false}
              />
            ))}
            {/* The reaches themselves: dots only. Joining them would draw a zig-zag that competes with the average. */}
            <Line
              dataKey="value"
              type="linear"
              stroke="none"
              connectNulls={false}
              isAnimationActive={false}
              dot={makeDot(false, (p) => ((p as { value?: number | null }).value ?? 0) < 0 ? 'below' : 'above')}
              activeDot={makeDot(true, () => 'above')}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

// ---------------------------------------------------------------------------
// Whole-path error by trial
// ---------------------------------------------------------------------------

interface PathErrorProps {
  points: TrialPoint[];
  bands: PhaseBand[];
  onSelectTrial: (trialNumber: number) => void;
}

/** "22.4% of the distance to the target, counterclockwise of the straight line", or "Straight to the target". */
function pathErrorWords(value: number): string {
  const rounded = Number(Math.abs(value).toFixed(1));
  if (rounded === 0) return 'A straight path to the target';
  return `On average ${rounded}% of the distance to the target ${value < 0 ? 'clockwise' : 'counterclockwise'} of the straight line`;
}

/**
 * The whole-path error of the path the participant saw, on every reach. Always
 * the cursor's path (the hand's where the cursor was hidden, as there was no
 * rotation then), whatever the page's hand/cursor switch says: once someone
 * has adapted, their hand path is MEANT to run off the straight line, so a
 * hand-path "error" would score good adaptation as a big error.
 */
export function PathErrorChart({ points, bands, onSelectTrial }: PathErrorProps) {
  const rows = useMemo(
    () => points.map((p) => ({ trial: p.trialNumber, value: p.pathErrorPct, isCatch: p.isCatch, point: p })),
    [points],
  );
  const plotted = rows.map((r) => r.value).filter((v): v is number => v !== null);
  if (plotted.length === 0) return null;

  // Round outward to multiples of 10%, always including 0, with a little headroom.
  const yMin = Math.floor((Math.min(0, ...plotted) - 3) / 10) * 10;
  const yMax = Math.ceil((Math.max(0, ...plotted) + 3) / 10) * 10;
  const yStep = yMax - yMin > 100 ? 20 : 10;
  const yTicks: number[] = [];
  for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax; v += yStep) yTicks.push(v);

  const legend: LegendItem[] = [{ key: 'dot', color: VIZ.move, label: 'Path error of the cursor on one reach' }];
  if (points.some((p) => p.isCatch)) legend.push({ key: 'diamond', color: VIZ.catchTrial, label: 'Catch trial (rotation off)' });

  return (
    <ChartCard
      id="path-error-chart"
      title="What you saw: how far the cursor’s whole path strayed from the straight line"
      intro={
        <>
          Each point is one whole outward reach: how far, on average along its path, the cursor ran to the side of the
          straight line from the start to the target, as a percentage of the distance to the target.{' '}
          <strong>0% is a straight path to the target.</strong> Above 0 is counterclockwise, the way the rotation pushed
          the cursor; below 0 is clockwise. Unlike the chart above, this includes any steering you did while moving.
          Where the cursor was hidden there was no rotation, so the point shows your hand’s path. This chart always
          shows the cursor, whichever path the switch above selects.
        </>
      }
      info={[METRIC_INFO.pathError, METRIC_INFO.aimVersusSteering]}
      legend={legend}
    >
      <div className="viz-plot is-clickable" style={{ height: 320 }} role="img" aria-label="Whole-path error of the cursor on each trial">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={rows}
            margin={PLOT_MARGIN}
            syncId={SYNC_ID}
            onClick={(state) => {
              const index = Number(state?.activeTooltipIndex);
              if (Number.isInteger(index) && rows[index]) onSelectTrial(rows[index].trial);
            }}
          >
            {renderBands(bands)}
            <CartesianGrid vertical={false} stroke={VIZ.grid} />
            <XAxis
              dataKey="trial"
              type="number"
              domain={[0.5, points.length + 0.5]}
              ticks={trialTicks(points.length)}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={{ stroke: VIZ.axis }}
              label={{ value: 'Trial', position: 'insideBottom', offset: -12, fill: VIZ.ink2, fontSize: 12 }}
            />
            <YAxis
              domain={[yMin, yMax]}
              ticks={yTicks}
              tickFormatter={(v: number) => `${v}%`}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={Y_AXIS_WIDTH}
              label={{
                value: '← clockwise   ·   counterclockwise →',
                angle: -90,
                position: 'insideLeft',
                offset: 4,
                style: { textAnchor: 'middle', fill: VIZ.ink2, fontSize: 12, whiteSpace: 'pre' },
              }}
            />
            {/* A straight path to the target. */}
            <ReferenceLine y={0} stroke={VIZ.muted} strokeWidth={1} />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: VIZ.muted, strokeWidth: 1 }}
              content={({ active, payload }) => {
                const point: TrialPoint | undefined = active ? payload?.[0]?.payload?.point : undefined;
                if (!point) return null;
                const tooltipRows = [];
                if (point.pathErrorPct !== null) {
                  tooltipRows.push({
                    value: formatSignedPct(point.pathErrorPct),
                    label: point.cursorShown ? 'path error of the cursor' : 'path error (cursor hidden: your hand’s path)',
                    color: point.isCatch ? VIZ.catchTrial : VIZ.move,
                  });
                }
                tooltipRows.push({ value: formatSignedDeg(point.rotationDeg, 2), label: 'cursor rotation on this reach' });
                const note =
                  point.pathErrorPct !== null
                    ? pathErrorWords(point.pathErrorPct)
                    : !point.valid
                      ? `No value: this reach ${point.invalidReason === 'timeout' ? 'timed out' : `was not analysed (${point.invalidReason})`}.`
                      : 'No value for this reach.';
                return <TooltipCard heading={`Trial ${point.trialNumber} · ${blockName(point, bands)}`} rows={tooltipRows} note={note} />;
              }}
            />
            <Line
              dataKey="value"
              type="linear"
              stroke={VIZ.move}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              connectNulls={false}
              isAnimationActive={false}
              dot={makeDot(false, (p) => ((p as { value?: number | null }).value ?? 0) < 0 ? 'below' : 'above')}
              activeDot={makeDot(true, () => 'above')}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
