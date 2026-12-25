import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline, Text as SvgText } from 'react-native-svg';
import { COLORS } from '@/lib/theme';

export interface SeriesPoint {
  date: string;
  value: number;
}

export interface AccountLike {
  id: string;
  account_type: string;
  class: string | null;
  current_balance: number | string | null;
  include_in_cash_balance: boolean | null;
}

export interface TxLike {
  date: string;
  amount: number | string;
  type: string;
  status: string | null;
  bank_account_id: string | null;
  category_account_id: string | null;
  is_transfer_pair: boolean | null;
}

export interface NetWorthGraphData {
  history: SeriesPoint[];
  projection: SeriesPoint[];
  retirementDate: string | null;
  retirementAge: number | null;
  todayValue: number;
}

export const CHART_GREEN = '#0d9f6e';
export const CHART_GREEN_FILL = 'rgba(13, 159, 110, 0.13)';
export const CHART_BLUE = '#2f6fd0';
export const CHART_BLUE_FILL = 'rgba(47, 111, 208, 0.13)';
export const CHART_GRID = '#d3dde8';

const PLOT_TOP = 16;
const PLOT_BOTTOM_GAP = 26;
const MIN_RANGE = 20000;
const PLOT_LEFT = 2;
const PLOT_RIGHT = 4;
const RETIREMENT_LINE = '#b9c6d4';

export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function toNumber(value: number | string | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function accountBalance(account: AccountLike): number {
  const balance = toNumber(account.current_balance);
  return account.class === 'liability' ? -balance : balance;
}

function relevantTransactions(accounts: AccountLike[], transactions: TxLike[], cashOnly: boolean): { date: string; flow: number }[] {
  const ids = new Set(
    (cashOnly
      ? accounts.filter((a) => a.include_in_cash_balance === true || (a.class !== 'liability' && a.account_type === 'Bank Account'))
      : accounts
    ).map((a) => a.id)
  );
  return transactions
    .filter((t) => {
      if (t.type === 'transfer' || t.is_transfer_pair || t.status === 'pending') return false;
      const accountId = t.bank_account_id ?? t.category_account_id;
      return accountId !== null && ids.has(accountId);
    })
    .map((t) => ({
      date: t.date,
      flow: t.type === 'income' ? Math.abs(toNumber(t.amount)) : -Math.abs(toNumber(t.amount)),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Rebuilds daily history from today's balance by rewinding each posted,
// non-transfer transaction. The chart's left edge starts at the first
// financial event so the line never sits flat at zero.
export function buildHistory(accounts: AccountLike[], transactions: TxLike[], startKey: string | null, cashOnly = false): SeriesPoint[] {
  const tracked = cashOnly
    ? accounts.filter((a) => a.include_in_cash_balance === true || (a.class !== 'liability' && a.account_type === 'Bank Account'))
    : accounts;
  const today = dateKey(new Date());
  const currentValue = tracked.reduce((sum, account) => sum + accountBalance(account), 0);
  const flows = relevantTransactions(tracked, transactions, cashOnly);
  if (flows.length === 0) return [{ date: today, value: currentValue }];

  const firstChange = flows[0].date;
  const start = startKey && startKey <= today && startKey <= firstChange ? startKey : firstChange;
  const totalFlow = flows.reduce((sum, flow) => sum + flow.flow, 0);

  const startDate = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${today}T00:00:00`);
  const totalDays = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / 86400000));
  const step = totalDays > 240 ? 14 : totalDays > 110 ? 7 : totalDays > 50 ? 2 : 1;

  const points: SeriesPoint[] = [];
  let accumulated = 0;
  let cursor = 0;
  for (let offset = 0; offset <= totalDays; offset += step) {
    const day = new Date(startDate);
    day.setDate(day.getDate() + offset);
    const key = dateKey(day);
    while (cursor < flows.length && flows[cursor].date <= key) {
      accumulated += flows[cursor].flow;
      cursor += 1
    }
    points.push({ date: key, value: currentValue - (totalFlow - accumulated) });
  }
  if (points[points.length - 1].date !== today) points.push({ date: today, value: currentValue });
  return points;
}

// Earliest meaningful date for the timeline: the first posted transaction or
// an asset account's start/purchase date, whichever is earlier. Anchoring to
// an asset purchase lets the chart reach back years before Savvy was used.
export function historyStartKey(accounts: AccountLike[], transactions: TxLike[], cashOnly = false): string | null {
  const tracked = cashOnly
    ? accounts.filter((a) => a.include_in_cash_balance === true || (a.class !== 'liability' && a.account_type === 'Bank Account'))
    : accounts;
  const today = dateKey(new Date());
  let earliest: string | null = null;
  const flows = relevantTransactions(tracked, transactions, cashOnly);
  if (flows.length > 0) earliest = flows[0].date;
  for (const account of tracked) {
    const raw = (account as AccountLike & { start_date?: string | null; purchase_date?: string | null }).start_date
      ?? (account as AccountLike & { purchase_date?: string | null }).purchase_date
      ?? null;
    if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw <= today) {
      if (earliest === null || raw < earliest) earliest = raw;
    }
  }
  return earliest;
}

export interface ProjectionResult {
  projection: SeriesPoint[];
  needed: SeriesPoint[];
  retirementDate: string | null;
  retirementAge: number;
}

// Two-phase retirement model. Accumulation: current balance compounds at the
// growth rate plus monthly contributions until retirement. Decumulation:
// contributions stop, monthly withdrawals begin and rise with inflation, and
// the remaining balance grows at a conservative post-retirement return, so
// the curve peaks at retirement then declines (or holds if growth wins).
export function buildProjection(args: {
  todayValue: number;
  dateOfBirth: string | null;
  retirementAge: number;
  monthlySavings: number;
  monthlySpending: number;
  annualGrowthRate: number;
}): ProjectionResult | null {
  if (!args.dateOfBirth) return null;
  const birth = new Date(`${args.dateOfBirth}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;

  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const beforeBirthday =
    now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  if (age < 0 || age >= 90) return null;

  const monthlyRate = Math.pow(1 + args.annualGrowthRate / 100, 1 / 12) - 1;
  const decumulationAnnualRate = Math.min(args.annualGrowthRate - 2, 5);
  const decumulationMonthlyRate = Math.pow(1 + Math.max(decumulationAnnualRate, 0) / 100, 1 / 12) - 1;
  const monthlyInflation = 0.02 / 12;
  const monthsToRetire = Math.max(0, (args.retirementAge - age) * 12);
  const totalMonths = (90 - age) * 12;
  const growth = (rate: number, months: number): number =>
    rate > 0 ? (Math.pow(1 + rate, months) - 1) / rate : months;

  const projection: SeriesPoint[] = [];
  const needed: SeriesPoint[] = [];
  for (let months = 0; months <= totalMonths; months += 12) {
    const date = new Date(now.getFullYear(), now.getMonth() + months, now.getDate());
    const key = dateKey(date);
    let value: number;
    if (months <= monthsToRetire) {
      value = args.todayValue * Math.pow(1 + monthlyRate, months) + args.monthlySavings * growth(monthlyRate, months);
    } else {
      const after = months - monthsToRetire;
      const withdrawal = args.monthlySpending * Math.pow(1 + monthlyInflation, after);
      const retirementValue =
        args.todayValue * Math.pow(1 + monthlyRate, monthsToRetire) + args.monthlySavings * growth(monthlyRate, monthsToRetire);
      value = Math.max(
        0,
        retirementValue * Math.pow(1 + decumulationMonthlyRate, after) - withdrawal * growth(decumulationMonthlyRate, after)
      );
    }
    projection.push({ date: key, value });
    needed.push({ date: key, value: 0 });
  }

  const retirementDate = monthsToRetire === 0 ? dateKey(now) : dateKey(new Date(now.getFullYear(), now.getMonth() + monthsToRetire, now.getDate()));
  return { projection, needed, retirementDate, retirementAge: args.retirementAge };
}

export function changeFromLastMonth(history: SeriesPoint[]): number | null {
  if (history.length < 2) return null;
  const todayPoint = history[history.length - 1];
  const target = new Date(`${todayPoint.date}T00:00:00`);
  target.setDate(target.getDate() - 30);
  const targetKey = dateKey(target);
  let base: SeriesPoint | null = null;
  for (const point of history) {
    if (point.date <= targetKey) base = point;
    else break;
  }
  if (!base || base.value === 0) return null;
  return ((todayPoint.value - base.value) / Math.abs(base.value)) * 100;
}

function niceStep(raw: number): number {
  if (raw <= 0) return MIN_RANGE / 4;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const multiple of [1, 2, 2.5, 5, 10]) {
    if (multiple * power >= raw) return multiple * power;
  }
  return 10 * power;
}

function formatTick(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1000000) return sign + '$' + (abs / 1000000).toFixed(abs >= 10000000 ? 0 : 1) + 'M';
  if (abs >= 1000) return sign + '$' + (abs / 1000).toFixed(abs >= 100000 ? 0 : 1) + 'K';
  return sign + '$' + Math.round(abs);
}

function formatMonthYear(dateKeyStr: string): string {
  return new Date(`${dateKeyStr}T00:00:00`).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

interface NetWorthGraphProps {
  data: NetWorthGraphData;
  width: number;
  lineColor: string;
  fillColor: string;
  showProjection: boolean;
  ageFraction: number;
}

export function NetWorthGraph({ data, width, lineColor, fillColor, showProjection, ageFraction }: NetWorthGraphProps) {
  const height = 208;
  const plotHeight = height - PLOT_TOP - PLOT_BOTTOM_GAP;
  const history = data.history;
  if (history.length < 2) return null;

  const clampedAgeFraction = Math.min(Math.max(ageFraction, 0.12), 0.88);

  const todayKey = history[history.length - 1].date;
  const startMs = new Date(`${history[0].date}T00:00:00`).getTime();
  const todayMs = new Date(`${todayKey}T00:00:00`).getTime();
  const projection = showProjection ? data.projection : [];
  const hasProjection = projection.length > 1;
  const plotWidth = Math.max(width - PLOT_LEFT - PLOT_RIGHT, 1);

  // Today's horizontal position is driven by the user's age, not the amount
  // of history: a 20-year-old has Today far left, a 55-year-old far right.
  const historyFraction = hasProjection ? clampedAgeFraction : 1;
  const todayX = PLOT_LEFT + plotWidth * historyFraction;

  const xFor = (key: string): number => {
    const ms = new Date(`${key}T00:00:00`).getTime();
    if (ms <= todayMs) {
      return PLOT_LEFT + ((ms - startMs) / Math.max(todayMs - startMs, 1)) * (plotWidth * historyFraction);
    }
    const endMs = new Date(`${projection[projection.length - 1].date}T00:00:00`).getTime();
    return todayX + ((ms - todayMs) / Math.max(endMs - todayMs, 1)) * (plotWidth * (1 - historyFraction));
  };

  const today = history[history.length - 1].value;
  const historyValues = history.map((point) => point.value);
  const projectionValues = projection.map((point) => point.value);
  const TODAY_VERTICAL_POSITION = 0.55;
  const historyAbove = Math.max(Math.max(...historyValues) - today, 0);
  const historyBelow = Math.max(today - Math.min(...historyValues), 0);
  const historySpan = Math.max(
    historyAbove / TODAY_VERTICAL_POSITION,
    historyBelow / (1 - TODAY_VERTICAL_POSITION),
    MIN_RANGE
  );
  const historyTop = today + TODAY_VERTICAL_POSITION * historySpan;
  const yForHistory = (value: number): number => PLOT_TOP + ((historyTop - value) / historySpan) * plotHeight;

  const projectionFloor = hasProjection ? Math.min(Math.min(...projectionValues), 0) : 0;
  const projectionAbove = hasProjection ? Math.max(Math.max(...projectionValues) - today, 0) : historyAbove;
  const projectionBelow = hasProjection ? Math.max(today - projectionFloor, 0) : historyBelow;
  const projectionSpan = Math.max(
    projectionAbove / TODAY_VERTICAL_POSITION,
    projectionBelow / (1 - TODAY_VERTICAL_POSITION),
    MIN_RANGE
  );
  const projectionTop = today + TODAY_VERTICAL_POSITION * projectionSpan;
  const yForProjection = (value: number): number => PLOT_TOP + ((projectionTop - value) / projectionSpan) * plotHeight;

  const todayY = yForHistory(today);
  const bottomY = PLOT_TOP + plotHeight;

  const historyPoints = history.map((point) => `${xFor(point.date).toFixed(1)},${yForHistory(point.value).toFixed(1)}`);
  const projectionPoints = projection.map((point) => `${xFor(point.date).toFixed(1)},${yForProjection(point.value).toFixed(1)}`);
  const lastX = hasProjection ? xFor(projection[projection.length - 1].date) : todayX;
  const retirementX = data.retirementDate ? xFor(data.retirementDate) : null;
  const retirementPoint = data.retirementDate
    ? projection.reduce<SeriesPoint | null>((closest, point) => {
        if (!closest) return point;
        const pointDistance = Math.abs(new Date(`${point.date}T00:00:00`).getTime() - new Date(`${data.retirementDate}T00:00:00`).getTime());
        const closestDistance = Math.abs(new Date(`${closest.date}T00:00:00`).getTime() - new Date(`${data.retirementDate}T00:00:00`).getTime());
        return pointDistance < closestDistance ? point : closest;
      }, null)
    : null;
  const retirementValue = retirementPoint?.value ?? null;

  const historyStep = niceStep(historySpan / 4);
  const projectionStep = niceStep(projectionSpan / 4);
  const historyGridValues: number[] = [];
  const projectionGridValues: number[] = [];
  for (let index = 1; index <= 4; index += 1) {
    const aboveValue = today + historyStep * index;
    const belowValue = today - historyStep * index;
    if (yForHistory(aboveValue) >= PLOT_TOP + 14) historyGridValues.push(aboveValue);
    if (yForHistory(belowValue) <= bottomY - 12) historyGridValues.push(belowValue);
  }
  for (let index = 1; index <= 4; index += 1) {
    const aboveValue = today + projectionStep * index;
    const belowValue = today - projectionStep * index;
    if (yForProjection(aboveValue) >= PLOT_TOP + 14) projectionGridValues.push(aboveValue);
    if (belowValue >= projectionFloor && yForProjection(belowValue) <= bottomY - 12) projectionGridValues.push(belowValue);
  }
  if (projectionFloor < today && yForProjection(projectionFloor) <= bottomY && !projectionGridValues.includes(projectionFloor)) {
    projectionGridValues.push(projectionFloor);
  }
  const hasRetirementGridline = retirementValue !== null && projectionGridValues.every((value) => Math.abs(value - retirementValue) > projectionStep * 0.15);

  return (
    <View style={styles.wrap}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {historyGridValues.map((value) => {
          const y = yForHistory(value);
          return <Line key={`grid-l-${value}`} x1={PLOT_LEFT} y1={y} x2={todayX} y2={y} stroke={CHART_GRID} strokeWidth={1} />;
        })}
        {projectionGridValues.map((value) => {
          const y = yForProjection(value);
          return <Line key={`grid-r-${value}`} x1={todayX} y1={y} x2={width - PLOT_RIGHT} y2={y} stroke={CHART_GRID} strokeWidth={1} />;
        })}
        {hasRetirementGridline && retirementValue !== null && (
          <Line x1={todayX} y1={yForProjection(retirementValue)} x2={width - PLOT_RIGHT} y2={yForProjection(retirementValue)} stroke={CHART_GRID} strokeWidth={1} />
        )}
        <Line x1={PLOT_LEFT} y1={todayY} x2={width - PLOT_RIGHT} y2={todayY} stroke={CHART_GRID} strokeWidth={1} strokeDasharray="4 4" />
        <SvgText x={PLOT_LEFT + 2} y={todayY - 4} fontSize={9} fill={COLORS.muted}>
          {formatTick(today)}
        </SvgText>
        {hasProjection && (
          <SvgText x={width - PLOT_RIGHT - 2} y={todayY - 4} fontSize={9} fill={COLORS.muted} textAnchor="end">
            {formatTick(today)}
          </SvgText>
        )}
        {historyGridValues.map((value) => (
          <SvgText key={`label-l-${value}`} x={PLOT_LEFT + 2} y={yForHistory(value) - 4} fontSize={9} fill={COLORS.muted}>
            {formatTick(value)}
          </SvgText>
        ))}
        {projectionGridValues.map((value) => (
          <SvgText key={`label-r-${value}`} x={width - PLOT_RIGHT - 2} y={yForProjection(value) - 4} fontSize={9} fill={COLORS.muted} textAnchor="end">
            {formatTick(value)}
          </SvgText>
        ))}
        {hasRetirementGridline && retirementValue !== null && (
          <SvgText x={width - PLOT_RIGHT - 2} y={yForProjection(retirementValue) - 4} fontSize={9} fill={COLORS.muted} textAnchor="end">
            {formatTick(retirementValue)}
          </SvgText>
        )}
        {hasProjection && (
          <Polygon
            points={[`${todayX},${bottomY}`, ...projectionPoints, `${lastX},${bottomY}`].join(' ')}
            fill="rgba(16, 185, 129, 0.06)"
          />
        )}
        <Polygon points={[`${PLOT_LEFT},${bottomY}`, ...historyPoints, `${todayX},${bottomY}`].join(' ')} fill={fillColor} />
        {hasProjection && (
          <Polyline points={projectionPoints.join(' ')} fill="none" stroke={CHART_GREEN} strokeWidth={2.5} strokeDasharray="7 5" />
        )}
        <Polyline points={historyPoints.join(' ')} fill="none" stroke={lineColor} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        <Line x1={todayX} y1={PLOT_TOP} x2={todayX} y2={bottomY} stroke={COLORS.blueDark} strokeWidth={1.5} strokeDasharray="4 3" />
        {retirementX !== null && data.retirementAge !== null && retirementValue !== null && retirementX > todayX + 8 && retirementX < width - PLOT_RIGHT && (
          <Line x1={retirementX} y1={PLOT_TOP} x2={retirementX} y2={bottomY} stroke={RETIREMENT_LINE} strokeWidth={1} strokeDasharray="3 5" />
        )}
        <Circle cx={todayX} cy={todayY} r={4.5} fill={lineColor} stroke={COLORS.background} strokeWidth={2} />
        {retirementX !== null && data.retirementAge !== null && retirementValue !== null && retirementX > todayX + 8 && retirementX < width - PLOT_RIGHT && (
          <Circle cx={retirementX} cy={yForProjection(retirementValue)} r={4.5} fill={CHART_GREEN} stroke={COLORS.background} strokeWidth={2} />
        )}
        <SvgText x={PLOT_LEFT} y={PLOT_TOP - 3} fontSize={9} fill={COLORS.muted}>
          Actual
        </SvgText>
        <SvgText x={todayX} y={PLOT_TOP - 3} fontSize={9} fill={COLORS.muted} textAnchor="middle">
          Today
        </SvgText>

        {retirementX !== null && data.retirementAge !== null && retirementX > todayX + 8 && retirementX < width - PLOT_RIGHT && (
          <SvgText x={retirementX} y={bottomY + 12} fontSize={9} fill={COLORS.muted} textAnchor="middle">
            {`Age ${data.retirementAge}`}
          </SvgText>
        )}
        <SvgText x={PLOT_LEFT} y={bottomY + 12} fontSize={9} fill={COLORS.muted}>
          {formatMonthYear(history[0].date)}
        </SvgText>
        <SvgText x={width - PLOT_RIGHT} y={bottomY + 12} fontSize={9} fill={COLORS.muted} textAnchor="end">
          {hasProjection ? 'Age 90' : 'Today'}
        </SvgText>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 4 },
});

export function formatMonthLabel(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long' });
}
