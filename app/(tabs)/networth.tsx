import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { supabase } from '@/lib/supabase';
import { cachedQuery } from '@/lib/dataCache';
import { COLORS } from '@/lib/theme';
import { useAuth } from '@/context/AuthContext';
import { useProfile } from '@/context/ProfileContext';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { HouseholdHeader } from '@/components/shell/HouseholdHeader';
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
  type InspectedValue,
  type MonthPoint,
  type TimelineData,
} from '@/components/dashboard/NetWorthTimelineChart';
import { NetWorthBreakdownTable, type BreakdownAccount } from '@/components/dashboard/NetWorthBreakdownTable';

interface Account extends AccountLike {
  display_name: string;
  start_date?: string | null;
  purchase_date?: string | null;
}

interface RetirementSettings {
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

// Debt balances may be stored negative or positive; a debt amount is always
// positive. Net worth = assets - debts, so the black line sits below the top
// of the green asset bar whenever debt exists.
function debtAmount(classOrNull: string | null, balance: number | string | null): number {
  const value = Number(balance) || 0;
  return classOrNull === 'liability' ? Math.abs(value) : 0;
}

function assetAmount(classOrNull: string | null, balance: number | string | null): number {
  const value = Number(balance) || 0;
  return classOrNull === 'liability' ? 0 : Math.max(value, 0);
}

export default function NetWorthScreen() {
  const { user } = useAuth();
  const { activeProfile } = useProfile();
  const { refreshVersion, reportScroll } = useAppNavigation();
  const profileId = activeProfile?.id ?? null;
  const displayName = activeProfile?.display_name ?? 'Your Profile';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<TxLike[]>([]);
  const [dateOfBirth, setDateOfBirth] = useState<string | null>(null);
  const [retirement, setRetirement] = useState<RetirementSettings | null>(null);
  const [inspected, setInspected] = useState<InspectedValue | null>(null);
  const lastRefreshRef = useRef(refreshVersion);

  useEffect(() => {
    let cancelled = false;
    const force = refreshVersion !== lastRefreshRef.current;
    lastRefreshRef.current = refreshVersion;
    async function load(): Promise<void> {
      if (!user || !profileId) {
        if (!cancelled) {
          setLoading(false);
          setError('Sign in to see your net worth.');
        }
        return;
      }
      setError(null);
      const historyStart = new Date();
      historyStart.setFullYear(historyStart.getFullYear() - 3);
      const historyStartKey = historyStart.toISOString().slice(0, 10);
      const [accountResult, txResult, settingsResult, retirementResult] = await Promise.all([
        cachedQuery(`accounts:${profileId}`, () =>
          supabase
            .from('user_chart_of_accounts')
            .select('id, display_name, class, account_type, current_balance, include_in_cash_balance, start_date, purchase_date')
            .eq('profile_id', profileId)
            .eq('is_active', true)
            .limit(200), force),
        cachedQuery(`networth-tx:${profileId}:${historyStartKey}`, () =>
          supabase
            .from('transactions')
            .select('date, amount, type, status, bank_account_id, category_account_id, is_transfer_pair')
            .eq('profile_id', profileId)
            .eq('status', 'posted')
            .neq('type', 'transfer')
            .gte('date', historyStartKey)
            .order('date', { ascending: false })
            .limit(3000), force),
        cachedQuery(`settings:${user.id}`, () =>
          supabase.from('user_settings').select('date_of_birth').eq('id', user.id).maybeSingle(), force),
        cachedQuery(`retirement:${user.id}`, () =>
          supabase
            .from('retirement_settings')
            .select('retirement_age, monthly_savings, monthly_retirement_spending, assumed_growth_rate')
            .eq('user_id', user.id)
            .maybeSingle(), force),
      ]);
      if (cancelled) return;
      const firstError = accountResult.error ?? txResult.error ?? settingsResult.error ?? retirementResult.error;
      if (firstError) {
        setError('We could not load your net worth. Pull down to refresh and try again.');
        setLoading(false);
        return;
      }
      setAccounts((accountResult.data ?? []) as Account[]);
      setTransactions((txResult.data ?? []) as TxLike[]);
      const settings = settingsResult.data as { date_of_birth: string | null } | null;
      setDateOfBirth(settings?.date_of_birth ?? null);
      setRetirement((retirementResult.data as RetirementSettings | null) ?? null);
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [user, profileId, refreshVersion]);

  const trackedAccounts = useMemo(
    () => accounts.filter((account) => account.class === 'asset' || account.class === 'liability'),
    [accounts]
  );

  const netWorthToday = useMemo(
    () =>
      trackedAccounts.reduce(
        (sum, account) => sum + assetAmount(account.class, account.current_balance) - debtAmount(account.class, account.current_balance),
        0
      ),
    [trackedAccounts]
  );

  const startKey = useMemo(() => historyStartKey(trackedAccounts, transactions), [trackedAccounts, transactions]);

  const todayAssets = useMemo(
    () => trackedAccounts.reduce((sum, account) => sum + assetAmount(account.class, account.current_balance), 0),
    [trackedAccounts]
  );
  const todayDebts = useMemo(
    () => trackedAccounts.reduce((sum, account) => sum + debtAmount(account.class, account.current_balance), 0),
    [trackedAccounts]
  );

  // Monthly history of assets and debts: rewind today's totals through each
  // posted transaction, tracking asset and debt balances separately. Debt
  // totals never drop below zero, which is what pushed the net line above the
  // asset bars on early months before.
  const monthlyHistory = useMemo<MonthPoint[]>(() => {
    if (trackedAccounts.length === 0) return [];
    const assetIds = new Set(trackedAccounts.filter((a) => a.class !== 'liability').map((a) => a.id));
    const liabilityIds = new Set(trackedAccounts.filter((a) => a.class === 'liability').map((a) => a.id));

    const assetTotal = todayAssets;
    const debtTotal = todayDebts;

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
        // On a debt account, income reduces the debt; an expense increases it.
        return { date: t.date, amount: isLiability ? -signed : signed, isLiability };
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    if (flows.length === 0) {
      return [{ key: dateKey(new Date()), assets: assetTotal, liabilities: debtTotal, net: assetTotal - debtTotal, isActual: true }];
    }

    const firstChange = flows[0].date;
    const effectiveStart = startKey && startKey <= firstChange ? startKey : firstChange;
    const todayKey = dateKey(new Date());

    const byMonth = new Map<string, { assetFlow: number; debtFlow: number }>();
    for (const flow of flows) {
      const key = flow.date.slice(0, 7);
      const entry = byMonth.get(key) ?? { assetFlow: 0, debtFlow: 0 };
      if (flow.isLiability) entry.debtFlow -= flow.amount;
      else entry.assetFlow += flow.amount;
      byMonth.set(key, entry);
    }

    const months: MonthPoint[] = [];
    const startDate = new Date(`${effectiveStart.slice(0, 7)}-01T00:00:00`);
    const endDate = new Date(`${todayKey.slice(0, 7)}-01T00:00:00`);
    let totalAssetFlowAfterStart = 0;
    let totalDebtFlowAfterStart = 0;
    for (const flow of flows) {
      if (flow.date >= effectiveStart) {
        if (flow.isLiability) totalDebtFlowAfterStart -= flow.amount;
        else totalAssetFlowAfterStart += flow.amount;
      }
    }
    const startAssets = Math.max(assetTotal - totalAssetFlowAfterStart, 0);
    const startDebts = Math.max(debtTotal - totalDebtFlowAfterStart, 0);

    let runningAssets = startAssets;
    let runningDebts = startDebts;
    const cursorDate = new Date(startDate);
    while (cursorDate <= endDate) {
      const key = monthKey(cursorDate);
      const entry = byMonth.get(key);
      if (entry) {
        runningAssets = Math.max(runningAssets + entry.assetFlow, 0);
        runningDebts = Math.max(runningDebts + entry.debtFlow, 0);
      }
      const net = runningAssets - runningDebts;
      const isCurrentMonth = key === todayKey.slice(0, 7);
      months.push({
        key: isCurrentMonth ? todayKey : `${key}-01`,
        assets: runningAssets,
        liabilities: runningDebts,
        net,
        isActual: true,
      });
      cursorDate.setMonth(cursorDate.getMonth() + 1);
    }
    return months;
  }, [trackedAccounts, transactions, startKey, todayAssets, todayDebts]);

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

  // Per-account balances at an inspected past date: rewind each account from
  // today through its posted transactions after that date. Accounts with a
  // known start/purchase date after the inspected date did not exist yet and
  // are omitted. Projected dates use the projection's totals only.
  const breakdown = useMemo(() => {
    const inspectedDate = inspected?.date ?? dateKey(new Date());
    const isActual = inspected?.isActual ?? true;
    if (!isActual) {
      return {
        isActual,
        dateLabel: new Date(`${inspectedDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
        assets: inspected?.assets ?? todayAssets,
        liabilities: inspected?.liabilities ?? todayDebts,
        net: inspected?.net ?? netWorthToday,
        assetAccounts: [] as BreakdownAccount[],
        liabilityAccounts: [] as BreakdownAccount[],
      };
    }

    const flowsByAccount = new Map<string, { date: string; delta: number }[]>();
    for (const transaction of transactions) {
      if (transaction.type === 'transfer' || transaction.is_transfer_pair || transaction.status === 'pending') continue;
      const accountId = transaction.bank_account_id ?? transaction.category_account_id;
      if (!accountId) continue;
      if (transaction.date <= inspectedDate) continue;
      const isLiability = trackedAccounts.some((a) => a.id === accountId && a.class === 'liability');
      const signed = transaction.type === 'income' ? Math.abs(Number(transaction.amount)) : -Math.abs(Number(transaction.amount));
      const delta = isLiability ? -signed : signed;
      const list = flowsByAccount.get(accountId) ?? [];
      list.push({ date: transaction.date, delta });
      flowsByAccount.set(accountId, list);
    }

    const assetAccounts: BreakdownAccount[] = [];
    const liabilityAccounts: BreakdownAccount[] = [];
    for (const account of trackedAccounts) {
      const opened = account.start_date ?? account.purchase_date ?? null;
      if (typeof opened === 'string' && opened > inspectedDate) continue;
      const todayValue =
        account.class === 'liability'
          ? debtAmount(account.class, account.current_balance)
          : assetAmount(account.class, account.current_balance);
      let value = todayValue;
      for (const flow of flowsByAccount.get(account.id) ?? []) value -= flow.delta;
      value = Math.max(value, 0);
      const entry: BreakdownAccount = { id: account.id, name: account.display_name, type: account.account_type, amount: value };
      if (account.class === 'liability') liabilityAccounts.push(entry);
      else assetAccounts.push(entry);
    }

    return {
      isActual,
      dateLabel: new Date(`${inspectedDate}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      assets: assetAccounts.reduce((sum, a) => sum + a.amount, 0),
      liabilities: liabilityAccounts.reduce((sum, a) => sum + a.amount, 0),
      net:
        assetAccounts.reduce((sum, a) => sum + a.amount, 0) - liabilityAccounts.reduce((sum, a) => sum + a.amount, 0),
      assetAccounts,
      liabilityAccounts,
    };
  }, [inspected, trackedAccounts, transactions, todayAssets, todayDebts, netWorthToday]);

  const windowWidth = useWindowDimensions().width;
  const chartWidth = Math.min(Math.max(windowWidth - 32, 280), 720);

  if (loading) {
    return (
      <View style={styles.safe}>
        <HouseholdHeader displayName={displayName} />
        <View style={styles.center}>
          <ActivityIndicator color={COLORS.blue} size="large" />
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.safe}>
        <HouseholdHeader displayName={displayName} />
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.safe}>
      <HouseholdHeader displayName={displayName} />
      <ScrollView
          style={styles.page}
          contentContainerStyle={styles.content}
          onScroll={(event) => reportScroll(event.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
        >
        {timeline ? (
          <View style={styles.chartCard}>
            <NetWorthTimelineChart
              data={timeline}
              width={chartWidth}
              height={330}
              initialSpanMs={20 * 30.44 * 86400000}
              onInspect={setInspected}
            />
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>Add an account or record a transaction to start your net worth timeline.</Text>
          </View>
        )}

        {timeline && (
          <View style={styles.legendRow}>
            <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: LIABILITY_PINK }]} /><Text style={styles.legendText}>Debts</Text></View>
            <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: ASSET_GREEN }]} /><Text style={styles.legendText}>Assets</Text></View>
            <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#111827' }]} /><Text style={styles.legendText}>Net worth</Text></View>
          </View>
        )}

        <NetWorthBreakdownTable
          dateLabel={breakdown.dateLabel}
          isActual={breakdown.isActual}
          assets={breakdown.assets}
          liabilities={breakdown.liabilities}
          net={breakdown.net}
          assetAccounts={breakdown.assetAccounts}
          liabilityAccounts={breakdown.liabilityAccounts}
        />

        {!dateOfBirth && <View style={styles.noticeCard}><Text style={styles.noticeText}>Add your birth date in settings to see the projection to age 100.</Text></View>}
        <Text style={styles.hint}>Drag to move through time. Pinch to zoom.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  page: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: 16,
    paddingTop: 108,
    paddingBottom: 40,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  errorText: {
    fontFamily: 'Inter-Medium',
    fontSize: 14,
    color: COLORS.muted,
    textAlign: 'center',
  },
  chartCard: {
    marginTop: -108,
    marginHorizontal: -16,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 16,
    paddingTop: 124,
    paddingBottom: 12,
    alignItems: 'center',
    overflow: 'hidden',
    shadowOpacity: 0,
    elevation: 0,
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
