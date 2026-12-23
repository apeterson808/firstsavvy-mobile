import { Fragment, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { COLORS } from '@/lib/theme';

export const ASSET_GREEN = '#10b981';
export const LIABILITY_PINK = '#ec6c9c';
export const PROJECTION_GREEN = 'rgba(16, 185, 129, 0.45)';
export const PROJECTION_PINK = 'rgba(236, 108, 156, 0.4)';
const NET_LINE = '#1e293b';
const GRID = '#e2e8f0';
const TODAY_LINE = '#334158';

const PLOT_TOP = 14;
const PLOT_BOTTOM_GAP = 24;
const PLOT_LEFT = 8;
const MIN_SPAN_MS = 30 * 86400000; // 1 month
const MAX_SPAN_MS = 100 * 365.25 * 86400000; // 100 years
const PAD_DAYS = 100; // empty runway on both ends so any real date can reach the center line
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
  const clampOutside = (point: MonthPoint): InspectedValue => ({
    date: toKey(ms),
    assets: point.assets,
    liabilities: point.liabilities,
    net: point.net,
    isActual: ms <= todayMs,
  });
  if (ms <= toMs(months[0].key)) return clampOutside(months[0]);
  if (ms >= toMs(months[months.length - 1].key)) return clampOutside(months[months.length - 1]);
  let low = 0;
  let high = months.length - 1;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (toMs(months[mid].key) <= ms) low = mid;
    else high = mid;
  }
  const before = months[low];
  const after = months[high];
  const beforeMs = toMs(before.key);
  const fraction = (ms - beforeMs) / Math.max(toMs(after.key) - beforeMs, 1);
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
  if (abs >= 1000000) return sign + '$' + (abs / 1000000).toFixed(abs >= 10000000 ? 0 : 1) + 'M';
  if (abs >= 1000) return sign + '$' + (abs / 1000).toFixed(abs >= 100000 ? 0 : 1) + 'K';
  return sign + '$' + Math.round(abs);
}

function yScaleStep(raw: number): number {
  if (raw <= 0) return 1000;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const multiple of [1, 2, 2.5, 5, 10]) {
    if (multiple * power >= raw) return multiple * power;
  }
  return 10 * power;
}

// Tick spacing adapts to the visible span: months for short spans, then years,
// then every 5/10/25/50 years for the widest ones.
function chooseTickInterval(spanDays: number): { stepMonths: number; label: (date: Date) => string } {
  if (spanDays <= 45) return { stepMonths: 1, label: (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: '2-digit' }) };
  if (spanDays <= 100) return { stepMonths: 2, label: (d) => d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) };
  if (spanDays <= 200) return { stepMonths: 3, label: (d) => d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) };
  if (spanDays <= 500) return { stepMonths: 6, label: (d) => d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) };
  if (spanDays <= 1200) return { stepMonths: 12, label: (d) => String(d.getFullYear()) };
  if (spanDays <= 2500) return { stepMonths: 24, label: (d) => String(d.getFullYear()) };
  if (spanDays <= 6000) return { stepMonths: 60, label: (d) => String(d.getFullYear()) };
  if (spanDays <= 15000) return { stepMonths: 120, label: (d) => String(d.getFullYear()) };
  if (spanDays <= 32000) return { stepMonths: 300, label: (d) => String(d.getFullYear()) };
  return { stepMonths: 600, label: (d) => String(d.getFullYear()) };
}

interface NetWorthTimelineChartProps {
  data: TimelineData;
  width: number;
  height?: number;
  onInspect: (value: InspectedValue | null) => void;
}

// Fixed-center-line timeline chart: the center line stays fixed, dragging
// slides the timeline beneath it, and pinch zoom changes the visible span.
// The Y scale recomputes only when the span or center settles.
export function NetWorthTimelineChart({ data, width, height = 260, onInspect }: NetWorthTimelineChartProps) {
  const plotWidth = Math.max(width - PLOT_LEFT, 1);
  const plotHeight = height - PLOT_TOP - PLOT_BOTTOM_GAP;
  const halfWidth = PLOT_LEFT + plotWidth / 2;

  const todayMs = toMs(data.todayKey);
  const timelineStartMs = toMs(data.startKey) - PAD_DAYS * MS_PER_DAY;
  const timelineEndMs = toMs(data.endKey) + PAD_DAYS * MS_PER_DAY;

  const [spanMs, setSpanMs] = useState(() =>
    Math.min(Math.max((toMs(data.endKey) - todayMs) * 2 || 2 * 365.25 * MS_PER_DAY, 2 * 365.25 * MS_PER_DAY), MAX_SPAN_MS)
  );
  const [centerMs, setCenterMs] = useState(todayMs);
  const [panDelta, setPanDelta] = useState(0);

  const gestureRefs = useMemo(() => ({ panDelta: 0, spanMs: 0 }), []);
  gestureRefs.panDelta = panDelta;
  gestureRefs.spanMs = spanMs;

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .onUpdate((event) => setPanDelta(event.translationX))
        .onEnd(() => {
          setCenterMs((current) =>
            Math.min(
              Math.max(current - gestureRefs.panDelta * (gestureRefs.spanMs / plotWidth), timelineStartMs),
              timelineEndMs
            )
          );
          setPanDelta(0);
        }),
    [plotWidth, timelineStartMs, timelineEndMs, gestureRefs]
  );

  const pinch = useMemo(
    () =>
      Gesture.Pinch()
        .runOnJS(true)
        .onUpdate((event) => {
          if (event.scale > 0) {
            setSpanMs((current) => Math.min(Math.max(current / event.scale, MIN_SPAN_MS), MAX_SPAN_MS));
          }
        }),
    []
  );

  const gesture = useMemo(() => Gesture.Simultaneous(pan, pinch), [pan, pinch]);

  const effectiveCenter = useMemo(() => {
    const raw = centerMs - panDelta * (spanMs / plotWidth);
    return Math.min(Math.max(raw, timelineStartMs), timelineEndMs);
  }, [centerMs, panDelta, spanMs, plotWidth, timelineStartMs, timelineEndMs]);

  const scale = useMemo(() => {
    const visibleStart = effectiveCenter - spanMs / 2;
    const visibleEnd = effectiveCenter + spanMs / 2;
    let maxNet = -Infinity;
    let minNet = Infinity;
    for (const month of data.months) {
      const ms = toMs(month.key);
      if (ms < visibleStart - 45 * MS_PER_DAY || ms > visibleEnd + 45 * MS_PER_DAY) continue;
      if (month.net > maxNet) maxNet = month.net;
      if (month.net < minNet) minNet = month.net;
    }
    if (!Number.isFinite(maxNet)) {
      maxNet = 0;
      minNet = 0;
    }
    if (minNet > 0) minNet = 0;
    if (maxNet < 0) maxNet = 0;
    const pad = Math.max((maxNet - minNet) * 0.15, 500);
    const step = yScaleStep((maxNet - minNet + 2 * pad) / 4);
    const top = Math.ceil((maxNet + pad) / step) * step;
    const bottom = Math.floor((minNet - pad) / step) * step;
    return { top, bottom, step };
  }, [effectiveCenter, spanMs, data.months]);

  const yFor = (value: number): number => {
    const fraction = (value - scale.bottom) / Math.max(scale.top - scale.bottom, 1);
    return PLOT_TOP + (1 - fraction) * plotHeight;
  };
  const xFor = (ms: number): number => PLOT_LEFT + ((ms - (effectiveCenter - spanMs / 2)) / spanMs) * plotWidth;

  const zeroY = Math.min(Math.max(yFor(0), PLOT_TOP), PLOT_TOP + plotHeight);

  const ticks = useMemo(() => {
    const interval = chooseTickInterval(spanMs / MS_PER_DAY);
    const visibleStart = effectiveCenter - spanMs / 2;
    const visibleEnd = effectiveCenter + spanMs / 2;
    const result: { ms: number; label: string }[] = [];
    if (interval.stepMonths <= 12) {
      const startDate = new Date(visibleStart);
      let cursor = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
      while (cursor.getTime() > visibleStart) {
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() - interval.stepMonths, 1);
      }
      while (cursor.getTime() <= visibleEnd) {
        if (cursor.getTime() >= visibleStart) result.push({ ms: cursor.getTime(), label: interval.label(cursor) });
        cursor = new Date(cursor.getFullYear(), cursor.getMonth() + interval.stepMonths, 1);
      }
    } else {
      const yearStep = interval.stepMonths / 12;
      const startYear = Math.ceil(new Date(visibleStart).getFullYear() / yearStep) * yearStep;
      for (let year = startYear; year <= new Date(visibleEnd).getFullYear(); year += yearStep) {
        result.push({ ms: new Date(year, 0, 1).getTime(), label: interval.label(new Date(year, 0, 1)) });
      }
    }
    return result;
  }, [effectiveCenter, spanMs]);

  const gridLines = useMemo(() => {
    const lines: number[] = [];
    const startValue = Math.ceil(scale.bottom / scale.step) * scale.step;
    for (let value = startValue; value <= scale.top; value += scale.step) {
      lines.push(value);
    }
    return lines;
  }, [scale]);

  const bars = useMemo(() => {
    const visibleStart = effectiveCenter - spanMs / 2;
    const visibleEnd = effectiveCenter + spanMs / 2;
    return data.months
      .map((month) => ({ month, ms: toMs(month.key) }))
      .filter((entry) => entry.ms >= visibleStart - 45 * MS_PER_DAY && entry.ms <= visibleEnd + 45 * MS_PER_DAY);
  }, [effectiveCenter, spanMs, data.months]);

  const barWidth = useMemo(() => {
    const monthsVisible = spanMs / MS_PER_DAY / 30.44;
    if (monthsVisible <= 4) return 14;
    if (monthsVisible <= 16) return 8;
    if (monthsVisible <= 60) return 4;
    if (monthsVisible <= 240) return 2;
    return 1;
  }, [spanMs]);

  const linePoints = bars.map(({ month, ms }) => `${xFor(ms).toFixed(1)},${yFor(month.net).toFixed(1)}`).join(' ');

  const inspected = useMemo(() => interpolateMonth(data.months, effectiveCenter, todayMs), [data.months, effectiveCenter, todayMs]);

  const onInspectRef = useMemo(() => ({ current: onInspect }), []);
  onInspectRef.current = onInspect;
  useEffect(() => {
    onInspectRef.current(inspected);
  }, [inspected, onInspectRef]);

  return (
    <View>
      <GestureDetector gesture={gesture}>
        <View style={[styles.chartWrap, { width, height }]}>
          <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
            {gridLines.map((value) => {
              const y = yFor(value);
              return (
                <Fragment key={`grid-${value}`}>
                  <Line x1={PLOT_LEFT} y1={y} x2={width} y2={y} stroke={GRID} strokeWidth={1} />
                  <SvgText x={PLOT_LEFT + 2} y={y - 3} fontSize={9} fill={COLORS.muted}>
                    {formatMoney(value)}
                  </SvgText>
                </Fragment>
              );
            })}
            {bars.map(({ month, ms }) => {
              const x = xFor(ms);
              if (Math.abs(month.assets) < 0.5) return null;
              return (
                <Rect
                  key={`asset-${month.key}`}
                  x={x - barWidth / 2}
                  y={yFor(month.assets)}
                  width={barWidth}
                  height={Math.max(zeroY - yFor(month.assets), 0.5)}
                  fill={month.isActual ? ASSET_GREEN : PROJECTION_GREEN}
                />
              );
            })}
            {bars.map(({ month, ms }) => {
              const x = xFor(ms);
              if (Math.abs(month.liabilities) < 0.5) return null;
              return (
                <Rect
                  key={`liab-${month.key}`}
                  x={x - barWidth / 2}
                  y={zeroY}
                  width={barWidth}
                  height={Math.max(yFor(month.liabilities) - zeroY, 0.5)}
                  fill={month.isActual ? LIABILITY_PINK : PROJECTION_PINK}
                />
              );
            })}
            <Polyline points={linePoints} fill="none" stroke={NET_LINE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            <Line x1={PLOT_LEFT} y1={zeroY} x2={width} y2={zeroY} stroke={COLORS.border} strokeWidth={1} />
            <Line x1={halfWidth} y1={PLOT_TOP} x2={halfWidth} y2={PLOT_TOP + plotHeight} stroke={TODAY_LINE} strokeWidth={1.5} strokeDasharray="5 4" />
            <SvgText x={halfWidth} y={PLOT_TOP - 3} fontSize={9} fill={COLORS.blueDark} textAnchor="middle">
              {toKey(effectiveCenter).slice(0, 7)}
            </SvgText>
          </Svg>
        </View>
      </GestureDetector>
      <TouchableOpacity
        style={styles.todayButton}
        onPress={() => setCenterMs(todayMs)}
        activeOpacity={0.8}
      >
        <Text style={styles.todayButtonText}>Today</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  chartWrap: {
    backgroundColor: COLORS.white,
  },
  todayButton: {
    position: 'absolute',
    top: -6,
    right: 0,
    backgroundColor: COLORS.blueSoft,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  todayButtonText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 11,
    color: COLORS.blueDark,
  },
});
