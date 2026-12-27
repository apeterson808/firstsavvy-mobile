import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Line, Path, Polyline, Text as SvgText } from 'react-native-svg';
import { COLORS } from '@/lib/theme';

export const ASSET_GREEN = '#12bfa9';
export const LIABILITY_PINK = '#dc5b8e';
export const PROJECTION_GREEN = 'rgba(18, 191, 169, 0.48)';
export const PROJECTION_PINK = 'rgba(220, 91, 142, 0.45)';
const NET_LINE = '#111827';
const GRID = '#e8edf0';
const ZERO_LINE = '#cfd9dd';
const TODAY_LINE = '#334158';

const PLOT_TOP = 20;
const PLOT_BOTTOM_GAP = 36;
const PLOT_LEFT = 44; // room for dollar labels on the left edge
const MIN_SPAN_MS = 20 * 86400000;
const MAX_SPAN_MS = 100 * 365.25 * 86400000;
const PAD_DAYS = 100;
const MS_PER_DAY = 86400000;
const DAYS_PER_MONTH = 30.44;
// Pinch damping: finger movement raised to this power sets the zoom. A value
// BELOW 1 compresses the span change per gesture — the lower the number, the
// slower the zoom feels.
const ZOOM_DAMPING = 0.45;

// ~20 bars on screen at every zoom level. Zooming out regroups to coarser
// buckets (months -> 2mo -> ... -> 5yr max); zooming in refines to weeks then
// days. A new bucket level is picked once the current one would exceed
// MAX_BARS bars, so bars stay within a narrow width band.
const TARGET_BARS = 20;
const MAX_BARS = 30;
const MONTH_STEPS = [1, 2, 3, 6, 12, 24, 60];

type StepUnit = 'day' | 'week' | 'month';
interface Step { unit: StepUnit; count: number; ms: number }

function chooseStep(spanMs: number): Step {
  const candidates: Step[] = [
    { unit: 'day', count: 1, ms: MS_PER_DAY },
    { unit: 'week', count: 1, ms: 7 * MS_PER_DAY },
    { unit: 'week', count: 2, ms: 14 * MS_PER_DAY },
    ...MONTH_STEPS.map((count) => ({ unit: 'month' as const, count, ms: count * DAYS_PER_MONTH * MS_PER_DAY })),
  ];
  for (const step of candidates) {
    if (spanMs / step.ms <= MAX_BARS) return step;
  }
  return candidates[candidates.length - 1];
}

export interface MonthPoint {
  key: string;
  assets: number;
  liabilities: number;
  net: number;
  isActual: boolean;
}

export interface TimelineData {
  months: MonthPoint[];
  startKey: string;
  endKey: string;
  todayKey: string;
}

export interface InspectedValue {
  date: string;
  assets: number;
  liabilities: number;
  net: number;
  isActual: boolean;
}

function toMs(key: string): number {
  return new Date(`${key}T00:00:00`).getTime();
}

function toKey(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function monthIndex(ms: number): number {
  const date = new Date(ms);
  return date.getFullYear() * 12 + date.getMonth();
}

function msFromMonthIndex(index: number): number {
  return new Date(Math.floor(index / 12), ((index % 12) + 12) % 12, 1).getTime();
}

function interpolateMonth(months: MonthPoint[], ms: number, todayMs: number): InspectedValue | null {
  if (months.length === 0) return null;
  if (ms <= toMs(months[0].key)) {
    const point = months[0];
    return { date: toKey(ms), assets: point.assets, liabilities: point.liabilities, net: point.net, isActual: ms <= todayMs };
  }
  if (ms >= toMs(months[months.length - 1].key)) {
    const point = months[months.length - 1];
    return { date: toKey(ms), assets: point.assets, liabilities: point.liabilities, net: point.net, isActual: ms <= todayMs };
  }
  let low = 0;
  let high = months.length - 1;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (toMs(months[mid].key) <= ms) low = mid;
    else high = mid;
  }
  const before = months[low];
  const after = months[high];
  const fraction = (ms - toMs(before.key)) / Math.max(toMs(after.key) - toMs(before.key), 1);
  const lerp = (a: number, b: number): number => a + (b - a) * fraction;
  return {
    date: toKey(ms),
    assets: lerp(before.assets, after.assets),
    liabilities: lerp(before.liabilities, after.liabilities),
    net: lerp(before.net, after.net),
    isActual: ms <= todayMs,
  };
}

export function formatMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1000000) return `${sign}$${(abs / 1000000).toFixed(abs >= 10000000 ? 0 : 1)}M`;
  if (abs >= 1000) return `${sign}$${(abs / 1000000 >= 1 ? abs / 1000000 : abs / 1000).toFixed(abs >= 100000 ? 0 : 1)}${abs >= 1000000 ? 'M' : 'K'}`;
  return `${sign}$${Math.round(abs)}`;
}

function yScaleStep(raw: number): number {
  if (raw <= 0) return 1000;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const multiple of [1, 2, 2.5, 5, 10]) {
    if (multiple * power >= raw) return multiple * power;
  }
  return 10 * power;
}

function dayStartOf(ms: number): number {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

const EPOCH_LOCAL = new Date(1970, 0, 1).getTime();

function bucketStartOf(ms: number, step: Step): number {
  if (step.unit === 'month') {
    return msFromMonthIndex(Math.floor(monthIndex(ms) / step.count) * step.count);
  }
  const days = step.unit === 'week' ? step.count * 7 : step.count;
  const epochDays = Math.round((dayStartOf(ms) - EPOCH_LOCAL) / MS_PER_DAY);
  return EPOCH_LOCAL + (epochDays - (((epochDays % days) + days) % days)) * MS_PER_DAY;
}

function bucketEndOf(bucketMs: number, step: Step): number {
  if (step.unit === 'month') return msFromMonthIndex(monthIndex(bucketMs) + step.count);
  return bucketMs + step.ms;
}

function tickLabel(ms: number, step: Step): string {
  const date = new Date(ms);
  if (step.unit !== 'month') return date.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' });
  if (step.count < 12) {
    if (step.count === 1) return date.toLocaleDateString('en-US', { month: 'short' });
    return `${date.toLocaleDateString('en-US', { month: 'short' })} ’${String(date.getFullYear()).slice(2)}`;
  }
  return String(date.getFullYear());
}

interface NetWorthTimelineChartProps {
  data: TimelineData;
  width: number;
  height?: number;
  initialSpanMs?: number;
  onInspect: (value: InspectedValue | null) => void;
}

// One rounded column per x-axis period: green assets above the zero line,
// pink debts below, color switching at the line. Larger dot markers on a thin
// net worth line, Mint-style. Pinching damped; dragging moves time beneath the
// fixed inspection line.
export function NetWorthTimelineChart({
  data,
  width,
  height = 330,
  initialSpanMs = TARGET_BARS * DAYS_PER_MONTH * MS_PER_DAY,
  onInspect,
}: NetWorthTimelineChartProps) {
  const plotWidth = Math.max(width - PLOT_LEFT, 1);
  const plotHeight = height - PLOT_TOP - PLOT_BOTTOM_GAP;
  const inspectionX = PLOT_LEFT + plotWidth / 2;
  const todayMs = toMs(data.todayKey);
  const timelineStartMs = toMs(data.startKey) - PAD_DAYS * MS_PER_DAY;
  const timelineEndMs = toMs(data.endKey) + PAD_DAYS * MS_PER_DAY;

  const [spanMs, setSpanMs] = useState(() => Math.min(Math.max(initialSpanMs, MIN_SPAN_MS), MAX_SPAN_MS));
  const [centerMs, setCenterMs] = useState(todayMs);
  const [panDelta, setPanDelta] = useState(0);
  // Mutable values the (stable) gesture callbacks read at event time. The
  // gesture objects must never be rebuilt mid-pinch: recreating them restarts
  // the recognizer, which resets its scale and makes zoom speed erratic.
  const gestureState = useRef({
    panDelta: 0,
    spanMs: Math.min(Math.max(initialSpanMs, MIN_SPAN_MS), MAX_SPAN_MS),
    pinchStart: 0,
    plotWidth: 1,
    timelineStartMs: 0,
    timelineEndMs: 0,
  });
  gestureState.current.panDelta = panDelta;
  gestureState.current.spanMs = spanMs;
  gestureState.current.plotWidth = plotWidth;
  gestureState.current.timelineStartMs = timelineStartMs;
  gestureState.current.timelineEndMs = timelineEndMs;

  const pan = useMemo(
    () => Gesture.Pan()
      .runOnJS(true)
      .onUpdate((event) => setPanDelta(event.translationX))
      .onEnd(() => {
        const state = gestureState.current;
        setCenterMs((current) => Math.min(Math.max(current - state.panDelta * (state.spanMs / state.plotWidth), state.timelineStartMs), state.timelineEndMs));
        setPanDelta(0);
      }),
    []
  );

  const pinch = useMemo(
    () => Gesture.Pinch()
      .runOnJS(true)
      .onBegin(() => {
        gestureState.current.pinchStart = gestureState.current.spanMs;
      })
      .onUpdate((event) => {
        if (event.scale > 0) {
          const state = gestureState.current;
          const next = state.pinchStart / Math.pow(event.scale, ZOOM_DAMPING);
          setSpanMs(Math.min(Math.max(next, MIN_SPAN_MS), MAX_SPAN_MS));
        }
      }),
    []
  );

  const gesture = useMemo(() => Gesture.Simultaneous(pan, pinch), [pan, pinch]);
  const effectiveCenter = Math.min(
    Math.max(centerMs - panDelta * (spanMs / plotWidth), timelineStartMs),
    timelineEndMs
  );
  const visibleStart = effectiveCenter - spanMs / 2;
  const visibleEnd = effectiveCenter + spanMs / 2;

  const step = useMemo(() => chooseStep(spanMs), [spanMs]);

  // The scale follows the visible time window (not today's position), so the
  // projected graph stays on the chart while scrolling into retirement.
  const scale = useMemo(() => {
    let maxValue = 0;
    let minValue = 0;
    for (const month of data.months) {
      const ms = toMs(month.key);
      if (ms < visibleStart - 45 * MS_PER_DAY || ms > visibleEnd + 45 * MS_PER_DAY) continue;
      maxValue = Math.max(maxValue, month.assets, month.net);
      minValue = Math.min(minValue, -month.liabilities, month.net);
    }
    const pad = Math.max((maxValue - minValue) * 0.12, 500);
    const step = yScaleStep((maxValue - minValue + pad * 2) / 4);
    return {
      top: Math.ceil((maxValue + pad) / step) * step,
      bottom: Math.floor((minValue - pad) / step) * step,
      step,
    };
  }, [data.months, visibleEnd, visibleStart]);

  const yFor = (value: number): number => PLOT_TOP + (1 - (value - scale.bottom) / Math.max(scale.top - scale.bottom, 1)) * plotHeight;
  const xFor = (ms: number): number => PLOT_LEFT + ((ms - visibleStart) / spanMs) * plotWidth;
  const zeroY = Math.min(Math.max(yFor(0), PLOT_TOP), PLOT_TOP + plotHeight);

  const gridLines = useMemo(() => {
    const values: number[] = [];
    for (let value = Math.ceil(scale.bottom / scale.step) * scale.step; value <= scale.top; value += scale.step) values.push(value);
    return values;
  }, [scale]);

  // One snapshot per x-axis bucket: the bucket's ENDING values (never summed),
  // drawn at the bucket's start so bars sit under their tick labels. Buckets
  // with no data carry the last known values (or zero before the financial
  // beginning), so the whole visible range is represented.
  const bars = useMemo(() => {
    const months = data.months;
    const result: { ms: number; assets: number; liabilities: number; net: number; isActual: boolean }[] = [];
    let ptr = 0;
    let carry: MonthPoint | null = null;
    let bucketMs = bucketStartOf(visibleStart - step.ms, step);
    const limit = visibleEnd + step.ms;
    while (bucketMs <= limit) {
      const bucketEnd = bucketEndOf(bucketMs, step);
      while (ptr < months.length && toMs(months[ptr].key) < bucketEnd) {
        carry = months[ptr];
        ptr += 1;
      }
      result.push({
        ms: bucketMs,
        assets: carry?.assets ?? 0,
        liabilities: carry?.liabilities ?? 0,
        net: carry?.net ?? 0,
        isActual: (carry?.isActual ?? true) && bucketMs <= todayMs,
      });
      // Month steps advance by exact calendar months; adding step.ms (an
      // average length) can land back inside the same bucket and stall.
      bucketMs = step.unit === 'month' ? bucketEndOf(bucketMs, step) : bucketMs + step.ms;
    }
    return result;
  }, [data.months, step, visibleEnd, visibleStart, todayMs]);

  const barWidth = Math.max(3, Math.min(26, (plotWidth / Math.max(bars.length, 1)) * 0.8));
  const labelEvery = Math.max(1, Math.ceil(bars.length / 8));
  const ticks = bars
    .filter((_, index) => index % labelEvery === 0)
    .map(({ ms }) => ({ ms, label: tickLabel(ms, step) }));
  const linePoints = bars.map(({ ms, net }) => `${xFor(ms).toFixed(1)},${yFor(net).toFixed(1)}`).join(' ');
  const inspected = useMemo(() => interpolateMonth(data.months, effectiveCenter, todayMs), [data.months, effectiveCenter, todayMs]);
  const onInspectRef = useMemo(() => ({ current: onInspect }), []);
  onInspectRef.current = onInspect;

  useEffect(() => {
    onInspectRef.current(inspected);
  }, [inspected, onInspectRef]);

  // Rounded column paths: the asset and debt parts of one bar join at the zero
  // line, with the column capped round at its top and bottom like Mint's.
  function columnPath(x: number, topY: number, bottomY: number, roundTop: boolean, roundBottom: boolean): string {
    const h = Math.max(bottomY - topY, 0);
    const r = Math.min(barWidth / 2, h / 2, 9);
    const left = x - barWidth / 2;
    const right = x + barWidth / 2;
    const top = roundTop ? `M ${left},${topY + r} Q ${left},${topY} ${left + r},${topY} L ${right - r},${topY} Q ${right},${topY} ${right},${topY + r}` : `M ${left},${topY} L ${right},${topY}`;
    const bottom = roundBottom ? `L ${right},${bottomY - r} Q ${right},${bottomY} ${right - r},${bottomY} L ${left + r},${bottomY} Q ${left},${bottomY} ${left},${bottomY - r}` : `L ${right},${bottomY} L ${left},${bottomY}`;
    return `${top} ${bottom} Z`;
  }

  return (
    <View style={styles.outer}>
      <GestureDetector gesture={gesture}>
        <View style={[styles.chartWrap, { width, height }]}>
          <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
            {gridLines.map((value) => {
              const y = yFor(value);
              return <Fragment key={`grid-${value}`}>
                <Line x1={PLOT_LEFT} y1={y} x2={width} y2={y} stroke={GRID} strokeWidth={1} />
                <SvgText x={PLOT_LEFT - 6} y={y + 3} fontSize={9} fill={COLORS.muted} textAnchor="end">{formatMoney(value)}</SvgText>
              </Fragment>;
            })}
            {bars.map(({ ms, assets, liabilities, isActual }) => {
              const x = xFor(ms);
              const assetTop = yFor(assets);
              const debtBottom = yFor(-liabilities);
              const green = isActual ? ASSET_GREEN : PROJECTION_GREEN;
              const pink = isActual ? LIABILITY_PINK : PROJECTION_PINK;
              return <Fragment key={`bar-${ms}`}>
                {assets > 0 && liabilities > 0 && (
                  <>
                    <Path d={columnPath(x, assetTop, zeroY, true, false)} fill={green} />
                    <Path d={columnPath(x, zeroY, debtBottom, false, true)} fill={pink} />
                  </>
                )}
                {assets > 0 && liabilities <= 0 && <Path d={columnPath(x, assetTop, zeroY, true, true)} fill={green} />}
                {assets <= 0 && liabilities > 0 && <Path d={columnPath(x, zeroY, debtBottom, true, true)} fill={pink} />}
              </Fragment>;
            })}
            <Polyline points={linePoints} fill="none" stroke={NET_LINE} strokeWidth={1.4} strokeLinejoin="round" strokeLinecap="round" />
            {bars.map(({ ms, net }) => <Circle key={`dot-${ms}`} cx={xFor(ms)} cy={yFor(net)} r={bars.length > 24 ? 2.5 : 4} fill={NET_LINE} />)}
            <Line x1={PLOT_LEFT} y1={zeroY} x2={width} y2={zeroY} stroke={ZERO_LINE} strokeWidth={1} />
            <Line x1={inspectionX} y1={PLOT_TOP} x2={inspectionX} y2={PLOT_TOP + plotHeight} stroke={TODAY_LINE} strokeWidth={1.5} strokeDasharray="5 4" />
            <SvgText x={inspectionX} y={PLOT_TOP - 6} fontSize={10} fill={COLORS.blueDark} textAnchor="middle">{effectiveCenter === todayMs ? 'Today' : step.unit === 'month' ? toKey(effectiveCenter).slice(0, 7) : toKey(effectiveCenter)}</SvgText>
            {ticks.map((tick) => <SvgText key={tick.ms} x={xFor(tick.ms)} y={height - 10} fontSize={9} fill={COLORS.muted} textAnchor="middle">{tick.label}</SvgText>)}
          </Svg>
        </View>
      </GestureDetector>
      <TouchableOpacity style={styles.todayButton} onPress={() => setCenterMs(todayMs)} activeOpacity={0.8}>
        <Text style={styles.todayButtonText}>Today</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { position: 'relative' },
  chartWrap: { backgroundColor: COLORS.white },
  todayButton: { position: 'absolute', top: 6, right: 8, backgroundColor: '#e8f4f1', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  todayButtonText: { fontFamily: 'Inter-SemiBold', fontSize: 11, color: COLORS.blueDark },
});
