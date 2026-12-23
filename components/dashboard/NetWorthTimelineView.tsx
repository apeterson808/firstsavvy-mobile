import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { CalendarDays, ChevronDown, ChevronLeft } from 'lucide-react-native';
import { COLORS } from '@/lib/theme';
import {
  historyStartKey,
  type AccountLike,
  type SeriesPoint,
  type TxLike,
} from '@/components/dashboard/NetWorthGraph';
import {
  ASSET_GREEN,
  LIABILITY_PINK,
  NetWorthTimelineChart,
  formatMoney,
  type InspectedValue,
  type MonthPoint,
  type TimelineData,
} from '@/components/dashboard/NetWorthTimelineChart';

export interface NetWorthTimelineAccount extends AccountLike {
  start_date?: string | null;
  purchase_date?: string | null;
}

export interface NetWorthTimelineRetirement {
  retirement_age: number | null;
  monthly_savings: number | null;
  monthly_retirement_spending: number | null;
  assumed_growth_rate: number | null;
}

const MAX_PROJECTION_AGE = 100;

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

// Projection to age 100 reuses the dashboard's two-phase model by extending its
// inputs: the age passed in is shifted so the engine's own age-90 cap becomes
// our age-100 cap.
function buildProjectionTo100(args: {
  todayValue: number;
  dateOfBirth: string | null;
  retirementAge: number;
  monthlySavings: number;
  monthlySpending: number;
  annualGrowthRate: number;
}): { series: SeriesPoint[]; todayKey: string } | null {
  if (!args.dateOfBirth) return null;
  const birth = new Date(`${args.dateOfBirth}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  const todayKey = dateKey(now);
  let age = now.getFullYear() - birth.getFullYear();
  if (now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())) age -= 1;
  if (age < 0 || age >= MAX_PROJECTION_AGE) return null;

  const monthlyRate = Math.pow(1 + args.annualGrowthRate / 100, 1 / 12) - 1;
  const decumulationAnnualRate = Math.min(Math.max(args.annualGrowthRate - 2, 0), 5);
  const decumulationMonthlyRate = Math.pow(1 + decumulationAnnualRate / 100, 1 / 12) - 1;
  const monthlyInflation = 0.02 / 12;
  const monthsToRetire = Math.max(0, (args.retirementAge - age) * 12);
  const totalMonths = (MAX_PROJECTION_AGE - age) * 12;
  const growth = (rate: number, months: number): number =>
    rate > 0 ? (Math.pow(1 + rate, months) - 1) / rate : months;

  const series: SeriesPoint[] = [];
  for (let months = 0; months <= totalMonths; months += 1) {
    const date = new Date(now.getFullYear(), now.getMonth() + months, now.getDate());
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
    series.push({ date: dateKey(date), value });
  }
  return { series, todayKey };
}

interface NetWorthTimelineViewProps {
  accounts: NetWorthTimelineAccount[];
  transactions: TxLike[];
  dateOfBirth: string | null;
  retirement: NetWorthTimelineRetirement | null;
  onBack: () => void;
}

// Mint-style net worth timeline rendered inside the dashboard shell: the app
// header, profile switcher, and bottom navigation stay visible; only this
// content area swaps in when the dashboard's net worth chart is tapped.
export function NetWorthTimelineView({ accounts, transactions, dateOfBirth, retirement, onBack }: NetWorthTimelineViewProps) {
  const [inspected, setInspected] = useState<InspectedValue | null>(null);

  const trackedAccounts = useMemo(
    () => accounts.filter((account) => account.class === 'asset' || account.class === 'liability'),
    [accounts]
  );

  const netWorthToday = useMemo(
    () =>
      trackedAccounts.reduce((sum, account) => {
        const balance = Number(account.current_balance) || 0;
        return sum + (account.class === 'liability' ? -balance : balance);
      }, 0),
    [trackedAccounts]
  );

  const startKey = useMemo(() => historyStartKey(trackedAccounts, transactions), [trackedAccounts, transactions]);

  const todayAssets = useMemo(
    () =>
      trackedAccounts.reduce((sum, account) => sum + (account.class === 'liability' ? 0 : Number(account.current_balance) || 0), 0),
    [trackedAccounts]
  );
  const todayLiabilities = useMemo(
    () =>
      trackedAccounts.reduce((sum, account) => sum + (account.class === 'liability' ? Number(account.current_balance) || 0 : 0), 0),
    [trackedAccounts]
  );

  // Monthly history of assets and liabilities: rewind today's totals through
  // each posted transaction, tracking asset and liability balances separately.
  const monthlyHistory = useMemo<MonthPoint[]>(() => {
    if (trackedAccounts.length === 0) return [];
    const assetIds = new Set(trackedAccounts.filter((a) => a.class !== 'liability').map((a) => a.id));
    const liabilityIds = new Set(trackedAccounts.filter((a) => a.class === 'liability').map((a) => a.id));

    const assetTotal = todayAssets;
    const liabilityTotal = todayLiabilities;

    const flows = transactions
      .filter((t) => {
        if (t.type === 'transfer' || t.is_transfer_pair || t.status === 'pending') return false;
        const accountId = t.bank_account_id ?? t.category_account_id;
        return accountId !== null && (assetIds.has(accountId) || liabilityIds.has(accountId));
      })
      .map((t) => {
        const accountId = t.bank_account_id ?? t.category_account_id;
        const isLiability = accountId !== null && liabilityIds.has(accountId);
        const signed = t.type === 'income' ? Math.abs(Number(t.amount)) : -Math.abs(Number(t.amount));
        // On a liability account, income reduces the debt; an expense increases it.
        return { date: t.date, amount: isLiability ? -signed : signed, isLiability };
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    if (flows.length === 0) {
      return [{ key: dateKey(new Date()), assets: assetTotal, liabilities: liabilityTotal, net: netWorthToday, isActual: true }];
    }

    const firstChange = flows[0].date;
    const effectiveStart = startKey && startKey <= firstChange ? startKey : firstChange;
    const todayKey = dateKey(new Date());

    // cumulative flows per month
    const byMonth = new Map<string, { assetFlow: number; liabilityFlow: number }>();
    for (const flow of flows) {
      const key = flow.date.slice(0, 7);
      const entry = byMonth.get(key) ?? { assetFlow: 0, liabilityFlow: 0 };
      if (flow.isLiability) entry.liabilityFlow += flow.amount;
      else entry.assetFlow += flow.amount;
      byMonth.set(key, entry);
    }

    const months: MonthPoint[] = [];
    const startDate = new Date(`${effectiveStart.slice(0, 7)}-01T00:00:00`);
    const endDate = new Date(`${todayKey.slice(0, 7)}-01T00:00:00`);
    let totalAssetFlowAfterStart = 0;
    let totalLiabilityFlowAfterStart = 0;
    for (const flow of flows) {
      if (flow.date >= effectiveStart) {
        if (flow.isLiability) totalLiabilityFlowAfterStart += flow.amount;
        else totalAssetFlowAfterStart += flow.amount;
      }
    }
    const startAssets = assetTotal - totalAssetFlowAfterStart;
    const startLiabilities = liabilityTotal - totalLiabilityFlowAfterStart;

    let runningAssets = startAssets;
    let runningLiabilities = startLiabilities;
    const cursorDate = new Date(startDate);
    while (cursorDate <= endDate) {
      const key = monthKey(cursorDate);
      const entry = byMonth.get(key);
      if (entry) {
        runningAssets += entry.assetFlow;
        runningLiabilities += entry.liabilityFlow;
      }
      const net = runningAssets - runningLiabilities;
      const isCurrentMonth = key === todayKey.slice(0, 7);
      months.push({
        key: isCurrentMonth ? todayKey : `${key}-01`,
        assets: runningAssets,
        liabilities: runningLiabilities,
        net,
        isActual: true,
      });
      cursorDate.setMonth(cursorDate.getMonth() + 1);
    }
    return months;
  }, [trackedAccounts, transactions, startKey, todayAssets, todayLiabilities, netWorthToday]);

  const projectionSeries = useMemo(() => {
    if (!dateOfBirth) return null;
    return buildProjectionTo100({
      todayValue: netWorthToday,
      dateOfBirth,
      retirementAge: retirement?.retirement_age ?? 65,
      monthlySavings: retirement?.monthly_savings ?? 2000,
      monthlySpending: retirement?.monthly_retirement_spending ?? 5000,
      annualGrowthRate: retirement?.assumed_growth_rate ?? 7,
    });
  }, [dateOfBirth, netWorthToday, retirement]);

  const timeline = useMemo<TimelineData | null>(() => {
    if (monthlyHistory.length === 0) return null;
    const months: MonthPoint[] = [...monthlyHistory];
    if (projectionSeries) {
      for (const point of projectionSeries.series) {
        if (point.date <= (monthlyHistory[monthlyHistory.length - 1]?.key ?? '')) continue;
        months.push({
          key: point.date,
          assets: Math.max(point.value, 0),
          liabilities: Math.max(-point.value, 0),
          net: point.value,
          isActual: false,
        });
      }
    }
    return {
      months,
      startKey: months[0].key,
      endKey: months[months.length - 1].key,
      todayKey: dateKey(new Date()),
    };
  }, [monthlyHistory, projectionSeries]);

  const windowWidth = useWindowDimensions().width;
  const chartWidth = Math.min(Math.max(windowWidth - 48, 280), 720);

  const currentNet = inspected?.net ?? netWorthToday;
  const isActual = inspected?.isActual ?? true;
  const dateLabel = new Date(`${inspected?.date ?? dateKey(new Date())}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <TouchableOpacity style={styles.backButton} onPress={onBack} activeOpacity={0.8}>
        <ChevronLeft size={17} color={COLORS.blue} strokeWidth={2.2} />
        <Text style={styles.backButtonText}>Back to Dashboard</Text>
      </TouchableOpacity>

      <View style={styles.filterPanel}>
        <View style={styles.filterField}>
          <Text style={styles.filterLabel}>From</Text>
          <View style={styles.filterSelect}>
            <Text style={styles.filterValue}>All Accounts</Text>
            <ChevronDown size={16} color={COLORS.muted} />
          </View>
        </View>
        <View style={styles.filterField}>
          <Text style={styles.filterLabel}>During</Text>
          <View style={styles.filterSelect}>
            <Text style={styles.filterValue}>1 year</Text>
            <ChevronDown size={16} color={COLORS.muted} />
          </View>
        </View>
        <TouchableOpacity style={styles.calendarButton} activeOpacity={0.75}>
          <CalendarDays size={20} color={COLORS.blueDark} />
        </TouchableOpacity>
      </View>

      {timeline ? (
        <View style={styles.chartCard}>
          <NetWorthTimelineChart
            data={timeline}
            width={chartWidth}
            height={330}
            initialSpanMs={365.25 * 86400000}
            onInspect={setInspected}
          />
        </View>
      ) : (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>Add an account or record a transaction to start your net worth timeline.</Text>
        </View>
      )}

      <View style={styles.legendRow}>
        <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: LIABILITY_PINK }]} /><Text style={styles.legendText}>Debts</Text></View>
        <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: ASSET_GREEN }]} /><Text style={styles.legendText}>Assets</Text></View>
        <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#111827' }]} /><Text style={styles.legendText}>Net worth</Text></View>
      </View>

      <View style={styles.detailCard}>
        <View style={styles.detailHeader}>
          <Text style={styles.detailDate}>{dateLabel}</Text>
          <Text style={styles.detailStatus}>{isActual ? 'Actual' : 'Projected'}</Text>
        </View>
        <Text style={[styles.detailNet, { color: currentNet >= 0 ? COLORS.text : COLORS.red }]}>{formatMoney(currentNet)}</Text>
        <View style={styles.detailRow}>
          <View><Text style={styles.detailLabel}>Assets</Text><Text style={styles.detailValue}>{formatMoney(inspected?.assets ?? todayAssets)}</Text></View>
          <View><Text style={styles.detailLabel}>Debts</Text><Text style={styles.detailValue}>{formatMoney(inspected?.liabilities ?? todayLiabilities)}</Text></View>
        </View>
      </View>

      {!dateOfBirth && <View style={styles.noticeCard}><Text style={styles.noticeText}>Add your birth date in settings to see the projection to age 100.</Text></View>}
      <Text style={styles.hint}>Drag to move through time. Pinch to zoom.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  backButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#e8f4f1',
    marginBottom: 12,
  },
  backButtonText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 13,
    color: COLORS.blue,
  },
  filterPanel: {
    backgroundColor: '#f4f7f8',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    marginBottom: 14,
  },
  filterField: {
    flex: 1,
  },
  filterLabel: {
    fontFamily: 'Inter-Medium',
    fontSize: 11,
    color: COLORS.muted,
    marginBottom: 5,
  },
  filterSelect: {
    height: 38,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#aeb9bf',
    backgroundColor: COLORS.white,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  filterValue: {
    fontFamily: 'Inter-Regular',
    fontSize: 12,
    color: COLORS.text,
  },
  calendarButton: {
    height: 38,
    width: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartCard: {
    backgroundColor: COLORS.white,
    borderRadius: 10,
    overflow: 'hidden',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    paddingVertical: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  legendText: {
    fontFamily: 'Inter-Regular',
    fontSize: 12,
    color: COLORS.muted,
  },
  detailCard: {
    backgroundColor: '#f4f7f8',
    borderRadius: 12,
    padding: 14,
    marginTop: 4,
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailDate: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 13,
    color: COLORS.text,
  },
  detailStatus: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 11,
    color: COLORS.blueDark,
    textTransform: 'uppercase',
  },
  detailNet: {
    fontFamily: 'Nunito-ExtraBold',
    fontSize: 26,
    marginTop: 2,
    marginBottom: 10,
  },
  detailRow: {
    flexDirection: 'row',
    gap: 28,
  },
  detailLabel: {
    fontFamily: 'Inter-Regular',
    fontSize: 11,
    color: COLORS.muted,
  },
  detailValue: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 14,
    color: COLORS.text,
    marginTop: 2,
  },
  emptyCard: {
    backgroundColor: '#f4f7f8',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: 'Inter-Medium',
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
  },
  noticeCard: {
    backgroundColor: COLORS.warningSoft,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  noticeText: {
    fontFamily: 'Inter-Medium',
    fontSize: 12,
    color: COLORS.blueDark,
  },
  hint: {
    fontFamily: 'Inter-Medium',
    fontSize: 11,
    color: COLORS.lightMuted,
    textAlign: 'center',
    marginTop: 12,
  },
});
