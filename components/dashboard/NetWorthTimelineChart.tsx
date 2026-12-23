import { Fragment, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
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
const MIN_SPAN_MS = 30 * 86400000;
const MAX_SPAN_MS = 100 * 365.25 * 86400000;
const PAD_DAYS = 100;
const MS_PER_DAY = 86400000;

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
  if (abs >= 1000) return `${sign}$${(abs / 1000).toFixed(abs >= 100000 ? 0 : 1)}K`;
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

function chooseTickInterval(spanDays: number): { stepMonths: number; label: (date: Date) => string } {
  if (spanDays <= 450) return { stepMonths: 1, label: (date) => date.toLocaleDateString('en-US', { month: 'short' }) };
  if (spanDays <= 1200) return { stepMonths: 3, label: (date) => date.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }) };
  if (spanDays <= 2500) return { stepMonths: 6, label: (date) => date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) };
  if (spanDays <= 6000) return { stepMonths: 12, label: (date) => String(date.getFullYear()) };
  if (spanDays <= 15000) return { stepMonths: 60, label: (date) => String(date.getFullYear()) };
  if (spanDays <= 32000) return { stepMonths: 120, label: (date) => String(date.getFullYear()) };
  return { stepMonths: 300, label: (date) => String(date.getFullYear()) };
}

interface NetWorthTimelineChartProps {
  data: TimelineData;
  width: number;
  height?: number;
  initialSpanMs?: number;
  onInspect: (value: InspectedValue | null) => void;
}

// Mint-style monthly bars with a fixed inspection line. Pinching changes the
// visible time span; dragging moves time beneath the line without moving it.
export function NetWorthTimelineChart({
  data,
  width,
  height = 330,
  initialSpanMs = 365.25 * MS_PER_DAY,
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
  const gestureRefs = useMemo(() => ({ panDelta: 0, spanMs, pinchStart: spanMs }), [spanMs]);
  gestureRefs.panDelta = panDelta;
  gestureRefs.spanMs = spanMs;

  const pan = useMemo(
    () => Gesture.Pan()
      .runOnJS(true)
      .onUpdate((event) => setPanDelta(event.translationX))
      .onEnd(() => {
        setCenterMs((current) => Math.min(Math.max(current - gestureRefs.panDelta * (gestureRefs.spanMs / plotWidth), timelineStartMs), timelineEndMs));
        setPanDelta(0);
      }),
    [gestureRefs, plotWidth, timelineStartMs, timelineEndMs]
  );

  const pinch = useMemo(
    () => Gesture.Pinch()
      .runOnJS(true)
      .onBegin(() => {
        gestureRefs.pinchStart = gestureRefs.spanMs;
      })
      .onUpdate((event) => {
        if (event.scale > 0) setSpanMs(Math.min(Math.max(gestureRefs.pinchStart / event.scale, MIN_SPAN_MS), MAX_SPAN_MS));
      }),
    [gestureRefs]
  );

  const gesture = useMemo(() => Gesture.Simultaneous(pan, pinch), [pan, pinch]);
  const effectiveCenter = Math.min(
    Math.max(centerMs - panDelta * (spanMs / plotWidth), timelineStartMs),
    timelineEndMs
  );
  const visibleStart = effectiveCenter - spanMs / 2;
  const visibleEnd = effectiveCenter + spanMs / 2;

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

  const ticks = useMemo(() => {
    const interval = chooseTickInterval(spanMs / MS_PER_DAY);
    const result: { ms: number; label: string }[] = [];
    const startDate = new Date(visibleStart);
    let cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const endDate = new Date(visibleEnd);
    while (cursor.getTime() > visibleStart) cursor = new Date(cursor.getFullYear(), cursor.getMonth() - interval.stepMonths, 1);
    while (cursor <= endDate) {
      if (cursor.getTime() >= visibleStart) result.push({ ms: cursor.getTime(), label: interval.label(cursor) });
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + interval.stepMonths, 1);
    }
    return result;
  }, [spanMs, visibleEnd, visibleStart]);

  const bars = useMemo(() => data.months
    .map((month) => ({ month, ms: toMs(month.key) }))
    .filter(({ ms }) => ms >= visibleStart - 45 * MS_PER_DAY && ms <= visibleEnd + 45 * MS_PER_DAY), [data.months, visibleEnd, visibleStart]);
  const monthsVisible = spanMs / MS_PER_DAY / 30.44;
  // Mint's bars are chunky: nearly touching between months.
  const barWidth = Math.max(3, Math.min(18, (plotWidth / Math.max(monthsVisible, 1)) * 0.8));
  const linePoints = bars.map(({ month, ms }) => `${xFor(ms).toFixed(1)},${yFor(month.net).toFixed(1)}`).join(' ');
  const inspected = useMemo(() => interpolateMonth(data.months, effectiveCenter, todayMs), [data.months, effectiveCenter, todayMs]);
  const onInspectRef = useMemo(() => ({ current: onInspect }), []);
  onInspectRef.current = onInspect;

  useEffect(() => {
    onInspectRef.current(inspected);
  }, [inspected, onInspectRef]);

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
            {bars.map(({ month, ms }) => {
              const x = xFor(ms);
              return <Fragment key={month.key}>
                {month.assets > 0 && <Rect x={x - barWidth / 2} y={yFor(month.assets)} width={barWidth} height={Math.max(zeroY - yFor(month.assets), 1)} rx={1.5} fill={month.isActual ? ASSET_GREEN : PROJECTION_GREEN} />}
                {month.liabilities > 0 && <Rect x={x - barWidth / 2} y={zeroY} width={barWidth} height={Math.max(yFor(-month.liabilities) - zeroY, 1)} rx={1.5} fill={month.isActual ? LIABILITY_PINK : PROJECTION_PINK} />}
              </Fragment>;
            })}
            <Polyline points={linePoints} fill="none" stroke={NET_LINE} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
            {bars.map(({ month, ms }) => <Circle key={`dot-${month.key}`} cx={xFor(ms)} cy={yFor(month.net)} r={2.6} fill={NET_LINE} />)}
            <Line x1={PLOT_LEFT} y1={zeroY} x2={width} y2={zeroY} stroke={ZERO_LINE} strokeWidth={1} />
            <Line x1={inspectionX} y1={PLOT_TOP} x2={inspectionX} y2={PLOT_TOP + plotHeight} stroke={TODAY_LINE} strokeWidth={1.5} strokeDasharray="5 4" />
            <SvgText x={inspectionX} y={PLOT_TOP - 6} fontSize={10} fill={COLORS.blueDark} textAnchor="middle">{effectiveCenter === todayMs ? 'Today' : toKey(effectiveCenter).slice(0, 7)}</SvgText>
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
