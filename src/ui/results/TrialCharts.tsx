/**
 * TrialCharts.tsx — the results page's one chart: how far the displayed cursor
 * strayed from a straight line on each reach, in the session's numbered phases,
 * with a running average. Catch trials are marked three ways (colour, a diamond
 * and the word "catch") so they never rely on colour alone; reaches without a
 * value are left as gaps rather than interpolated.
 *
 * Key exports: `DeviationChart`, `DEVIATION_AXIS_TITLE`.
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
import { formatSignedDeg, formatSignedPct } from '../presetText';
import { AXIS_TICK, ChartCard, SeriesDot, TooltipCard, VIZ, type LegendItem } from './chartTheme';
import {
  RUNNING_AVERAGE_HALF_WIDTH,
  type DeviationSeries,
  type PhaseBand,
  type TrialPoint,
} from './model';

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

// ---------------------------------------------------------------------------
// Deviation of the displayed cursor from a straight line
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
 * The one chart students see: how far the displayed cursor's whole path ran to
 * the side of the straight line to the target on each reach (0 = a straight
 * path), because that is the error the student saw and learned from. On a
 * hidden-cursor reach (a catch probe) it is where the cursor would have gone.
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
      title="How far the cursor strayed from a straight line on each reach"
      intro={
        <>
          Each dot is one reach: how far the displayed cursor’s path ran to the side of the straight line to the target,{' '}
          where 0 is a straight path, as a percentage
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
        aria-label='Deviation of the displayed cursor from a straight line, trial by trial, in three phases, with a running average'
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
                <AxisTitle viewBox={props.viewBox} lines={DEVIATION_AXIS_TITLE} />
              )}
            />
            {/* The reference everything is measured from, named in the margin so it never sits on the data. */}
            <ReferenceLine
              y={0}
              stroke={VIZ.muted}
              strokeWidth={1.5}
              label={{ value: 'a straight path', position: 'right', fill: VIZ.ink2, fontSize: 12, fontWeight: 600 }}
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
                    label: 'from a straight path',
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
