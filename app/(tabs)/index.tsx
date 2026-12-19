import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Polygon, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { router } from 'expo-router';
import {
  Bell,
  CalendarDays,
  CarFront,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  Flag,
  Landmark,
  Monitor,
  Plus,
  Salad,
  Sparkles,
  Star,
  Target,
  Utensils,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useProfile } from '@/context/ProfileContext';
import { supabase } from '@/lib/supabase';

interface Account {
  id: string;
  display_name: string;
  account_type: string;
  current_balance: number;
  color: string | null;
}

interface Transaction {
  id: string;
  description: string;
  amount: number;
  type: string;
  date: string;
  category_account_id: string | null;
}

interface Budget {
  id: string;
  name: string;
  accountName: string;
  allocated: number;
  spent: number;
}

interface ChildProfile {
  id: string;
  display_name: string | null;
  child_name: string;
  stars_balance: number;
  avatar_url: string | null;
  family_role: string | null;
}

interface NetWorthChartProps {
  values: number[];
  width: number;
}

interface SpendingChartProps {
  values: number[];
  width: number;
}

interface IncomeBarsProps {
  values: { label: string; income: number; spending: number }[];
  width: number;
}

type DashboardMode = 'netWorth' | 'spending' | 'income';
type RangeKey = 'MTD' | '30D' | '3M' | '6M' | 'YTD' | 'All';

const COLORS = {
  background: '#f1f4f7',
  white: '#ffffff',
  panel: '#f8fafc',
  paleBlue: '#cfe5f2',
  blue: '#69add3',
  blueDark: '#334158',
  blueSoft: '#dcecf5',
  border: '#cbd6e0',
  text: '#101827',
  muted: '#626b78',
  lightMuted: '#8c95a1',
  green: '#53b98f',
  red: '#ef5960',
  yellow: '#f4d05c',
};

const RANGE_OPTIONS: RangeKey[] = ['MTD', '30D', '3M', '6M', 'YTD', 'All'];

function money(value: number, digits = 2): string {
  return `$${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

function signedMoney(value: number): string {
  return `${value >= 0 ? '+' : '-'}${money(value)}`;
}

function initials(name: string): string {
  return name
    .trim()
    .split(' ')
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatMonth(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long' });
}

function formatDate(date: string): string {
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function getBudgetIcon(name: string): typeof CarFront {
  const normalized = name.toLowerCase();
  if (normalized.includes('media') || normalized.includes('internet')) return Monitor;
  if (normalized.includes('food') || normalized.includes('meal')) return Salad;
  if (normalized.includes('insurance') || normalized.includes('car')) return CarFront;
  return Target;
}

function NetWorthChart({ values, width }: NetWorthChartProps) {
  const height = 250;
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 0);
  const spread = max - min || 1;
  const points = values.map((value, index) => {
    const x = (index / Math.max(values.length - 1, 1)) * width;
    const y = height - ((value - min) / spread) * (height - 26) - 8;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const areaPoints = [`0,${height}`, ...points, `${width},${height}`].join(' ');
  const axisValues = [max, min + spread / 2, min];

  return (
    <View style={styles.chartRow}>
      <View style={styles.chartYAxis}>
        {axisValues.map((value, index) => (
          <Text key={`${value}-${index}`} style={styles.chartAxisLabel}>
            {value === 0 ? '$0' : `${value < 0 ? '-' : ''}$${Math.round(Math.abs(value) / 1000)}K`}
          </Text>
        ))}
      </View>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 1, 2].map((index) => {
          const y = 8 + index * ((height - 34) / 2);
          return <Line key={index} x1={0} y1={y} x2={width} y2={y} stroke={COLORS.border} strokeDasharray="2 4" />;
        })}
        <Polygon points={areaPoints} fill={COLORS.blueSoft} opacity={0.78} />
        <Polyline
          points={points.join(' ')}
          fill="none"
          stroke={COLORS.blue}
          strokeWidth={3}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.length > 0 && (() => {
          const last = points[points.length - 1].split(',');
          return <Circle cx={Number(last[0])} cy={Number(last[1])} r={5} fill={COLORS.blue} stroke={COLORS.white} strokeWidth={2} />;
        })()}
      </Svg>
    </View>
  );
}

function SpendingChart({ values, width }: SpendingChartProps) {
  const height = 245;
  const max = Math.max(...values, 1);
  const stepWidth = width / Math.max(values.length - 1, 1);
  const points: string[] = [];
  values.forEach((value, index) => {
    const x = index * stepWidth;
    const y = height - (value / max) * (height - 20) - 8;
    if (index === 0) {
      points.push(`${x},${y}`);
    } else {
      const previous = points[points.length - 1].split(',');
      points.push(`${x},${Number(previous[1])}`);
      points.push(`${x},${y}`);
    }
  });
  const areaPoints = [`0,${height}`, ...points, `${width},${height}`].join(' ');

  return (
    <View style={styles.chartRow}>
      <View style={styles.chartYAxis}>
        {[max, max / 2, 0].map((value, index) => (
          <Text key={index} style={styles.chartAxisLabel}>
            {value === 0 ? '$0' : `$${Math.round(value)}`}
          </Text>
        ))}
      </View>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 1, 2].map((index) => {
          const y = 8 + index * ((height - 34) / 2);
          return <Line key={index} x1={0} y1={y} x2={width} y2={y} stroke={COLORS.border} strokeDasharray="2 4" />;
        })}
        <Polygon points={areaPoints} fill="#e8eefb" opacity={0.9} />
        <Polyline points={points.join(' ')} fill="none" stroke="#4679e8" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

function IncomeBars({ values, width }: IncomeBarsProps) {
  const height = 260;
  const max = Math.max(...values.flatMap((item) => [item.income, item.spending]), 1);
  const groupWidth = width / Math.max(values.length, 1);
  const barWidth = Math.max(4, groupWidth * 0.18);

  return (
    <View style={styles.chartRow}>
      <View style={styles.chartYAxis}>
        {[max, max * 0.75, max * 0.5, max * 0.25, 0].map((value, index) => (
          <Text key={index} style={styles.chartAxisLabel}>
            {value === 0 ? '$0' : `$${Math.round(value / 1000)}k`}
          </Text>
        ))}
      </View>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 1, 2, 3, 4].map((index) => {
          const y = 8 + index * ((height - 40) / 4);
          return <Line key={index} x1={0} y1={y} x2={width} y2={y} stroke={COLORS.border} strokeDasharray="2 4" />;
        })}
        {values.map((item, index) => {
          const x = index * groupWidth + groupWidth * 0.36;
          const incomeHeight = (item.income / max) * (height - 48);
          const spendingHeight = (item.spending / max) * (height - 48);
          return (
            <View key={`${item.label}-${index}`}>
              <Rect x={x} y={height - 28 - incomeHeight} width={barWidth} height={incomeHeight} rx={2} fill={COLORS.green} />
              <Rect x={x + barWidth + 5} y={height - 28 - spendingHeight} width={barWidth} height={spendingHeight} rx={2} fill={COLORS.red} />
              {(index % 2 === 0 || index === values.length - 1) && (
                <SvgText x={x + barWidth} y={height - 8} textAnchor="middle" fill={COLORS.muted} fontSize="10">
                  {item.label}
                </SvgText>
              )}
            </View>
          );
        })}
      </Svg>
    </View>
  );
}

export default function DashboardScreen() {
  const { user, profile } = useAuth();
  const { activeProfile } = useProfile();
  const { width } = useWindowDimensions();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [pendingByChild, setPendingByChild] = useState<Record<string, number>>({});
  const [mode, setMode] = useState<DashboardMode>('netWorth');
  const [range, setRange] = useState<RangeKey>('MTD');
  const [spendingMonth, setSpendingMonth] = useState<Date>(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [spendingAccountId, setSpendingAccountId] = useState<string | null>(null);
  const [comparisonIsAverage, setComparisonIsAverage] = useState(true);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profileId = activeProfile?.id ?? profile?.id ?? null;
  const profileName = activeProfile?.display_name ?? profile?.display_name ?? '';
  const contentWidth = Math.min(Math.max(width - 44, 280), 720);
  const chartWidth = Math.max(contentWidth - 58, 220);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, user?.id]);

  async function load(): Promise<void> {
    if (!user || !profileId) {
      setLoading(false);
      return;
    }

    setError(null);
    const yearStart = new Date();
    yearStart.setFullYear(yearStart.getFullYear() - 1);

    try {
      const [accountResult, txResult, childResult, budgetResult] = await Promise.all([
        supabase
          .from('user_chart_of_accounts')
          .select('id, display_name, account_type, current_balance, color')
          .eq('profile_id', profileId)
          .eq('is_active', true)
          .order('current_balance', { ascending: false })
          .limit(6),
        supabase
          .from('transactions')
          .select('id, description, amount, type, date, category_account_id')
          .eq('profile_id', profileId)
          .gte('date', yearStart.toISOString().slice(0, 10))
          .order('date', { ascending: false })
          .limit(400),
        supabase
          .from('child_profiles')
          .select('id, display_name, child_name, stars_balance, avatar_url, family_role')
          .eq('parent_profile_id', profileId)
          .eq('is_active', true),
        supabase
          .from('budgets')
          .select('id, custom_name, allocated_amount, chart_account_id, user_chart_of_accounts(display_name)')
          .eq('profile_id', profileId)
          .eq('is_active', true)
          .order('order', { ascending: true }),
      ]);

      const firstError = accountResult.error ?? txResult.error ?? childResult.error ?? budgetResult.error;
      if (firstError) throw firstError;

      const loadedAccounts = (accountResult.data ?? []) as Account[];
      const loadedTransactions = (txResult.data ?? []) as Transaction[];
      const loadedChildren = (childResult.data ?? []) as ChildProfile[];
      setAccounts(loadedAccounts);
      setTransactions(loadedTransactions);
      setChildren(loadedChildren);

      const budgetRows = (budgetResult.data ?? []) as {
        id: string;
        custom_name: string | null;
        allocated_amount: string | number;
        chart_account_id: string | null;
        user_chart_of_accounts: { display_name: string } | { display_name: string }[] | null;
      }[];
      const monthStartKey = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
      const monthSpend: Record<string, number> = {};
      for (const transaction of loadedTransactions) {
        if (!transaction.category_account_id || transaction.date < monthStartKey || transaction.type === 'income') continue;
        monthSpend[transaction.category_account_id] = (monthSpend[transaction.category_account_id] ?? 0) + Math.abs(transaction.amount);
      }
      setBudgets(
        budgetRows.map((budget) => {
          const account = Array.isArray(budget.user_chart_of_accounts)
            ? budget.user_chart_of_accounts[0]
            : budget.user_chart_of_accounts;
          return {
            id: budget.id,
            name: budget.custom_name || account?.display_name || 'Unnamed',
            accountName: account?.display_name || 'All accounts',
            allocated: Number(budget.allocated_amount) || 0,
            spent: monthSpend[budget.chart_account_id ?? ''] ?? 0,
          };
        })
      );

      if (loadedChildren.length > 0) {
        const { data: pendingData, error: pendingError } = await supabase
          .from('task_completions')
          .select('child_profile_id')
          .in('child_profile_id', loadedChildren.map((child) => child.id))
          .eq('status', 'pending');
        if (pendingError) throw pendingError;
        const counts: Record<string, number> = {};
        for (const row of pendingData ?? []) {
          counts[row.child_profile_id] = (counts[row.child_profile_id] ?? 0) + 1;
        }
        setPendingByChild(counts);
      } else {
        setPendingByChild({});
      }
    } catch {
      setError('We could not load your dashboard. Pull to refresh and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  const totalBalance = useMemo(
    () =>
      accounts.reduce((sum, account) => {
        const balance = Number(account.current_balance) || 0;
        return sum + (account.account_type === 'credit_card' || account.account_type === 'loan' ? -balance : balance);
      }, 0),
    [accounts]
  );

  const rangeDays = range === 'MTD' ? new Date().getDate() : range === '30D' ? 30 : range === '3M' ? 90 : range === '6M' ? 180 : range === 'YTD' ? Math.max(1, Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 1).getTime()) / 86400000)) : 365;

  const netWorthSeries = useMemo(() => {
    const start = new Date();
    start.setDate(start.getDate() - rangeDays);
    const startKey = start.toISOString().slice(0, 10);
    const byDate = new Map<string, number>();
    for (const transaction of transactions) {
      if (transaction.date < startKey) continue;
      const signed = transaction.type === 'income' ? Math.abs(transaction.amount) : -Math.abs(transaction.amount);
      byDate.set(transaction.date, (byDate.get(transaction.date) ?? 0) + signed);
    }
    const sortedDates = [...byDate.keys()].sort();
    const step = rangeDays > 150 ? 14 : rangeDays > 45 ? 7 : 1;
    const values: number[] = [];
    let cursor = 0;
    let running = 0;
    const today = new Date();
    for (let offset = rangeDays; offset >= 0; offset -= step) {
      const date = new Date(today);
      date.setDate(today.getDate() - offset);
      const key = date.toISOString().slice(0, 10);
      while (cursor < sortedDates.length && sortedDates[cursor] <= key) {
        running += byDate.get(sortedDates[cursor]) ?? 0;
        cursor += 1;
      }
      values.push(running);
    }
    const endFlow = values[values.length - 1] ?? 0;
    const base = totalBalance - endFlow;
    return values.map((value) => base + value);
  }, [rangeDays, totalBalance, transactions]);

  const spendingTransactions = useMemo(
    () =>
      transactions.filter((transaction) => {
        const matchesMonth = transaction.date.slice(0, 7) === monthKey(spendingMonth);
        const matchesAccount = !spendingAccountId || transaction.category_account_id === spendingAccountId;
        return matchesMonth && transaction.type !== 'income' && matchesAccount;
      }),
    [spendingAccountId, spendingMonth, transactions]
  );

  const spendingSeries = useMemo(() => {
    const daysInMonth = new Date(spendingMonth.getFullYear(), spendingMonth.getMonth() + 1, 0).getDate();
    const values = Array.from({ length: daysInMonth }, () => 0);
    for (const transaction of spendingTransactions) {
      const day = Number(transaction.date.slice(8, 10)) - 1;
      if (day >= 0 && day < values.length) values[day] += Math.abs(transaction.amount);
    }
    let running = 0;
    return values.map((value) => {
      running += value;
      return running;
    });
  }, [spendingMonth, spendingTransactions]);

  const incomeBars = useMemo(() => {
    const result: { label: string; income: number; spending: number }[] = [];
    for (let index = 11; index >= 0; index -= 1) {
      const date = new Date();
      date.setMonth(date.getMonth() - index);
      const key = monthKey(date);
      const monthTransactions = transactions.filter((transaction) => transaction.date.slice(0, 7) === key);
      result.push({
        label: date.toLocaleDateString('en-US', { month: 'short' }),
        income: monthTransactions.filter((transaction) => transaction.type === 'income').reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0),
        spending: monthTransactions.filter((transaction) => transaction.type !== 'income').reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0),
      });
    }
    return result;
  }, [transactions]);

  const rangeIncome = transactions
    .filter((transaction) => transaction.type === 'income' && transaction.date >= new Date(Date.now() - rangeDays * 86400000).toISOString().slice(0, 10))
    .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
  const rangeSpending = transactions
    .filter((transaction) => transaction.type !== 'income' && transaction.date >= new Date(Date.now() - rangeDays * 86400000).toISOString().slice(0, 10))
    .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
  const spendingTotal = spendingTransactions.reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
  const selectedAccountLabel = spendingAccountId
    ? accounts.find((account) => account.id === spendingAccountId)?.display_name ?? 'All Accounts'
    : 'All Accounts';
  const displayName = profileName || 'Your Profile';
  const householdName = activeProfile?.household_name || 'Household';

  function cycleAccountFilter(): void {
    if (accounts.length === 0) return;
    const currentIndex = spendingAccountId ? accounts.findIndex((account) => account.id === spendingAccountId) : -1;
    const nextIndex = currentIndex + 1;
    setSpendingAccountId(nextIndex >= accounts.length ? null : accounts[nextIndex].id);
  }

  if (loading) {
    return (
      <View style={styles.loadingCenter}>
        <ActivityIndicator color={COLORS.blue} size="large" />
      </View>
    );
  }

  if (!user || !profileId) {
    return (
      <View style={styles.emptyCenter}>
        <Sparkles size={40} color={COLORS.blue} />
        <Text style={styles.emptyTitle}>No profile yet</Text>
        <Text style={styles.emptyText}>Create your first financial profile from the web app, then it will appear here.</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, width >= 900 && styles.contentWide]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={COLORS.blue} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.logoMark}>
            <Text style={styles.logoLetter}>S</Text>
            <View style={styles.logoOrbit} />
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.notificationButton} onPress={() => router.push('/(tabs)/kids')} activeOpacity={0.8}>
              <Bell size={25} color={COLORS.text} strokeWidth={1.8} />
              {Object.values(pendingByChild).some((count) => count > 0) && <View style={styles.notificationDot} />}
            </TouchableOpacity>
            <TouchableOpacity style={styles.profileButton} onPress={() => router.push('/(tabs)/profiles')} activeOpacity={0.8}>
              <CircleUserRound size={24} color={COLORS.text} strokeWidth={1.8} />
              <Text style={styles.profileButtonText}>Profile</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.modeTabs}>
          {([
            ['netWorth', 'Net Worth'],
            ['spending', 'Spending'],
            ['income', 'Income & Spending'],
          ] as [DashboardMode, string][]).map(([key, label]) => (
            <TouchableOpacity key={key} style={[styles.modeTab, mode === key && styles.modeTabActive]} onPress={() => setMode(key)} activeOpacity={0.85}>
              <Text style={[styles.modeTabText, mode === key && styles.modeTabTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {error && <Text style={styles.errorBanner}>{error}</Text>}

        <View style={styles.insightCard}>
          {mode === 'netWorth' && (
            <>
              <View style={styles.insightHeadingRow}>
                <View>
                  <Text style={styles.insightValue}>{totalBalance < 0 ? '-' : ''}{money(totalBalance)}</Text>
                  <Text style={styles.insightChange}>{netWorthSeries.length > 1 ? `${netWorthSeries[netWorthSeries.length - 1] - netWorthSeries[0] >= 0 ? '+' : '-'}${money(netWorthSeries[netWorthSeries.length - 1] - netWorthSeries[0], 2).replace('$', '')} from selected period` : '+0.0% from last month'}</Text>
                </View>
                <TouchableOpacity onPress={() => router.push('/(tabs)/accounts')} activeOpacity={0.8}>
                  <Text style={styles.viewDetails}>View Details <Text style={styles.arrowText}>→</Text></Text>
                </TouchableOpacity>
              </View>
              <View style={styles.rangePillRow}>
                {RANGE_OPTIONS.map((option) => (
                  <TouchableOpacity key={option} style={[styles.rangePill, range === option && styles.rangePillActive]} onPress={() => setRange(option)} activeOpacity={0.8}>
                    <Text style={[styles.rangePillText, range === option && styles.rangePillTextActive]}>{option}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {netWorthSeries.length > 1 ? <NetWorthChart values={netWorthSeries} width={chartWidth} /> : <View style={styles.chartEmpty}><Text style={styles.chartEmptyText}>Add transactions to see your net worth trend.</Text></View>}
            </>
          )}

          {mode === 'spending' && (
            <>
              <View style={styles.filterRow}>
                <TouchableOpacity style={styles.filterButton} onPress={() => setSpendingMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} activeOpacity={0.8}>
                  <ChevronLeft size={18} color={COLORS.text} />
                  <Text style={styles.filterButtonText}>{formatMonth(spendingMonth)}</Text>
                  <ChevronRight size={18} color={COLORS.text} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.filterButton} onPress={cycleAccountFilter} activeOpacity={0.8}>
                  <Text style={styles.filterButtonText} numberOfLines={1}>{selectedAccountLabel}</Text>
                  <ChevronDown size={17} color={COLORS.text} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.filterButton} onPress={() => setComparisonIsAverage((current) => !current)} activeOpacity={0.8}>
                  <Text style={styles.filterButtonText}>{comparisonIsAverage ? 'vs. Avg (3 mo)' : 'vs. Prior mo'}</Text>
                  <ChevronDown size={17} color={COLORS.text} />
                </TouchableOpacity>
              </View>
              <View style={styles.spendingSummary}>
                <View style={styles.spendingSummaryDate}>
                  <Text style={styles.summaryMain}>{formatMonth(spendingMonth)} {new Date().getDate()}</Text>
                  <Text style={styles.summarySecondary}>Avg (3 mo)</Text>
                  <Text style={styles.summaryOver}>Over</Text>
                </View>
                <View style={styles.summaryColumn}>
                  <Text style={styles.summaryHeader}>TODAY</Text>
                  <Text style={styles.summaryBlue}>{money(0)}</Text>
                  <Text style={styles.summarySecondary}>{money(spendingTotal / 3)}</Text>
                  <Text style={styles.summaryRed}>{money(spendingTotal)}</Text>
                </View>
                <View style={styles.summaryColumn}>
                  <Text style={styles.summaryHeader}>MTD</Text>
                  <Text style={styles.summaryBlue}>{money(spendingTotal)}</Text>
                  <Text style={styles.summarySecondary}>{money(spendingTotal / 3)}</Text>
                  <Text style={styles.summaryRed}>{money(spendingTotal)}</Text>
                </View>
              </View>
              {spendingSeries.length > 1 ? <SpendingChart values={spendingSeries} width={chartWidth} /> : <View style={styles.chartEmpty}><Text style={styles.chartEmptyText}>No spending in this month yet.</Text></View>}
            </>
          )}

          {mode === 'income' && (
            <>
              <View style={styles.insightHeadingRow}>
                <Text style={styles.insightValue}>{money(rangeIncome - rangeSpending)}</Text>
                <TouchableOpacity onPress={() => router.push('/(tabs)/transactions')} activeOpacity={0.8}>
                  <Text style={styles.viewDetails}>View Details <Text style={styles.arrowText}>→</Text></Text>
                </TouchableOpacity>
              </View>
              <View style={styles.legendRow}>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: COLORS.green }]} /><Text style={styles.legendText}>Income</Text></View>
                <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: COLORS.red }]} /><Text style={styles.legendText}>Spending</Text></View>
              </View>
              <IncomeBars values={incomeBars} width={chartWidth} />
              <View style={styles.rangePillRow}>
                {RANGE_OPTIONS.map((option) => (
                  <TouchableOpacity key={option} style={[styles.rangePill, range === option && styles.rangePillActive]} onPress={() => setRange(option)} activeOpacity={0.8}>
                    <Text style={[styles.rangePillText, range === option && styles.rangePillTextActive]}>{option}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}
        </View>

        <View style={styles.blueSection}>
          <SectionHeader title="Recent Transactions" action="View all →" onPress={() => router.push('/(tabs)/transactions')} light={false} />
          {transactions.length > 0 ? transactions.slice(0, 4).map((transaction) => {
            const isIncome = transaction.type === 'income';
            const accountName = accounts.find((account) => account.id === transaction.category_account_id)?.display_name ?? 'Plaid Saving';
            return (
              <TouchableOpacity key={transaction.id} style={styles.transactionCard} onPress={() => router.push('/(tabs)/transactions')} activeOpacity={0.85}>
                <View style={styles.transactionTop}>
                  <View style={styles.transactionCopy}>
                    <Text style={styles.transactionName} numberOfLines={1}>{transaction.description || 'Transaction'}</Text>
                    <Text style={styles.transactionMeta}>{formatDate(transaction.date)} · {accountName}</Text>
                  </View>
                  <Text style={[styles.transactionAmount, { color: isIncome ? COLORS.green : COLORS.red }]}>{isIncome ? '+' : '-'}{money(transaction.amount)}</Text>
                </View>
                <View style={styles.transactionBottom}>
                  <View style={styles.categorySelect}>
                    <Text style={[styles.categoryText, !transaction.category_account_id && styles.categoryPlaceholder]}>{transaction.category_account_id ? accountName : 'Category'}</Text>
                    <ChevronDown size={17} color={COLORS.text} />
                  </View>
                  <View style={styles.transactionArrow}><Text style={styles.transactionArrowText}>↗</Text></View>
                </View>
              </TouchableOpacity>
            );
          }) : <Text style={styles.sectionEmptyText}>No recent transactions</Text>}
        </View>

        <View style={styles.section}>
          <SectionHeader title="Budget Progress" action="View all →" onPress={() => router.push('/(tabs)/rewards')} />
          {budgets.length > 0 ? (
            <View style={styles.budgetGrid}>
              {budgets.slice(0, 4).map((budget, index) => {
                const ratio = budget.allocated > 0 ? Math.min(budget.spent / budget.allocated, 1) : 0;
                const Icon = getBudgetIcon(budget.name);
                const isBlue = index % 2 === 1;
                return (
                  <View key={budget.id} style={[styles.budgetCard, isBlue && styles.budgetCardBlue]}>
                    <View style={styles.budgetTitleRow}>
                      <Icon size={28} color={isBlue ? COLORS.white : COLORS.blue} strokeWidth={1.8} />
                      <View style={styles.budgetTitleCopy}>
                        <Text style={[styles.budgetName, isBlue && styles.budgetTextBlue]} numberOfLines={1}>{budget.name}</Text>
                        <Text style={[styles.budgetAccount, isBlue && styles.budgetTextBlue]} numberOfLines={1}>{budget.accountName}</Text>
                      </View>
                    </View>
                    <View style={styles.budgetAmountRow}>
                      <Text style={[styles.budgetAmount, isBlue && styles.budgetTextBlue]}>{money(budget.spent, 0)} / {money(budget.allocated, 0)}</Text>
                      <View style={styles.miniChart}><View style={[styles.miniChartFill, { height: `${Math.max(ratio * 100, 8)}%` as string, backgroundColor: isBlue ? '#b8dced' : '#f3a0a3' }]} /></View>
                    </View>
                    <View style={styles.budgetProgressRow}>
                      <View style={[styles.budgetProgressTrack, isBlue && styles.budgetProgressTrackBlue]}><View style={[styles.budgetProgressFill, { width: `${ratio * 100}%` as string, backgroundColor: isBlue ? COLORS.white : COLORS.blue }]} /></View>
                      <Text style={[styles.budgetPercent, isBlue && styles.budgetTextBlue]}>{Math.round(ratio * 100)}%</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : <Text style={styles.sectionEmptyText}>Create a budget to see your progress here.</Text>}
        </View>

        <View style={styles.section}>
          <SectionHeader title="Goals & Planning" action="View all →" onPress={() => undefined} />
          <View style={styles.goalSummary}>
            <View>
              <Text style={styles.goalTitle}>Total Saved</Text>
              <Text style={styles.goalAmount}>$0 / $21</Text>
            </View>
            <View style={styles.goalPercent}><Text style={styles.goalPercentText}>0%</Text></View>
          </View>
          <View style={styles.goalProgressTrack}><View style={styles.goalProgressFill} /></View>
          <View style={styles.goalRow}>
            <View style={styles.goalIcon}><Target size={25} color={COLORS.blue} strokeWidth={1.8} /></View>
            <View style={styles.goalCopy}><Text style={styles.goalName}>Text Place Holder</Text><View style={styles.goalLine}><View style={styles.goalLineFill} /></View></View>
            <Text style={styles.goalRight}>$0 / $21</Text>
          </View>
        </View>

        <View style={styles.householdSection}>
          <SectionHeader title={householdName} action="+ Add Family" onPress={() => router.push('/(tabs)/profiles')} light />
          <View style={styles.householdDivider} />
          <View style={styles.householdMembers}>
            {children.slice(0, 3).map((child) => {
              const childName = child.display_name ?? child.child_name;
              const pendingCount = pendingByChild[child.id] ?? 0;
              return (
                <TouchableOpacity key={child.id} style={styles.householdMember} onPress={() => router.push(`/(tabs)/kids/${child.id}`)} activeOpacity={0.8}>
                  <View style={styles.householdAvatarWrap}>
                    {child.avatar_url ? <Image source={{ uri: child.avatar_url }} style={styles.householdAvatar} /> : <View style={styles.householdAvatar}><Text style={styles.householdInitials}>{initials(childName)}</Text></View>}
                    {pendingCount > 0 && <View style={styles.pendingBadge}><Text style={styles.pendingBadgeText}>{pendingCount}</Text></View>}
                  </View>
                  <Text style={styles.householdName} numberOfLines={1}>{childName}</Text>
                  {child.family_role !== 'spouse_partner' && <View style={styles.starsRow}><Star size={12} color={COLORS.yellow} fill={COLORS.yellow} /><Text style={styles.starsText}>{child.stars_balance ?? 0}</Text></View>}
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity style={styles.householdMember} onPress={() => router.push('/(tabs)/profiles')} activeOpacity={0.8}>
              <View style={styles.addFamilyCircle}><Plus size={25} color={COLORS.muted} strokeWidth={1.4} /></View>
              <Text style={styles.addFamilyText}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.calendarCard}>
          <SectionHeader title="Calendar" action="View all →" onPress={() => undefined} />
          <View style={styles.calendarDateRow}>
            <ChevronLeft size={20} color={COLORS.text} />
            <View><Text style={styles.todayLabel}>TODAY</Text><Text style={styles.calendarDate}>Thursday, November 5</Text></View>
            <ChevronRight size={20} color={COLORS.text} />
          </View>
          <CalendarAction icon={<Utensils size={18} color={COLORS.text} />} label="Plan a meal" empty="No meals" />
          <CalendarAction icon={<CalendarDays size={18} color={COLORS.text} />} label="Create an event" empty="No events" />
          <CalendarAction icon={<Flag size={18} color={COLORS.text} />} label="Task Manager" empty="No Task" />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

interface SectionHeaderProps {
  title: string;
  action: string;
  onPress: () => void;
  light?: boolean;
}

function SectionHeader({ title, action, onPress, light = false }: SectionHeaderProps) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, light && styles.sectionTitleLight]}>{title}</Text>
      <TouchableOpacity onPress={onPress} activeOpacity={0.8}><Text style={[styles.sectionAction, light && styles.sectionActionLight]}>{action}</Text></TouchableOpacity>
    </View>
  );
}

interface CalendarActionProps {
  icon: React.ReactNode;
  label: string;
  empty: string;
}

function CalendarAction({ icon, label, empty }: CalendarActionProps) {
  return (
    <View style={styles.calendarActionWrap}>
      <TouchableOpacity style={styles.calendarAction} activeOpacity={0.8}>{icon}<Text style={styles.calendarActionText}>{label}</Text></TouchableOpacity>
      <Text style={styles.calendarEmpty}>{empty}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 22, paddingTop: 22, paddingBottom: 42 },
  contentWide: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  loadingCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  emptyCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, padding: 32 },
  emptyTitle: { marginTop: 14, fontFamily: 'Nunito-Bold', fontSize: 21, color: COLORS.text },
  emptyText: { marginTop: 8, fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 21, textAlign: 'center', color: COLORS.muted },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 34 },
  logoMark: { width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.blue, overflow: 'hidden' },
  logoLetter: { fontFamily: 'Nunito-ExtraBold', fontSize: 48, lineHeight: 52, color: COLORS.white },
  logoOrbit: { position: 'absolute', width: 57, height: 57, borderRadius: 29, borderWidth: 1.5, borderColor: COLORS.white, opacity: 0.7 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  notificationButton: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#edf0f2', shadowColor: '#617080', shadowOpacity: 0.15, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 3 },
  notificationDot: { position: 'absolute', top: 23, right: 21, width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.blue },
  profileButton: { height: 70, paddingHorizontal: 22, borderRadius: 35, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: COLORS.white, borderWidth: 1, borderColor: '#edf0f2', shadowColor: '#617080', shadowOpacity: 0.15, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 3 },
  profileButtonText: { fontFamily: 'Nunito-SemiBold', fontSize: 20, color: COLORS.text },
  modeTabs: { flexDirection: 'row', gap: 9, marginBottom: 38 },
  modeTab: { paddingHorizontal: 22, paddingVertical: 13, borderRadius: 26, backgroundColor: COLORS.blueDark },
  modeTabActive: { backgroundColor: COLORS.blue },
  modeTabText: { fontFamily: 'Nunito-Regular', fontSize: 19, color: COLORS.white },
  modeTabTextActive: { fontFamily: 'Nunito-SemiBold' },
  errorBanner: { marginBottom: 16, padding: 12, borderRadius: 12, backgroundColor: '#fff0f0', color: COLORS.red, fontFamily: 'Inter-Medium', fontSize: 12 },
  insightCard: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 22, borderRadius: 38, backgroundColor: COLORS.panel, shadowColor: '#708092', shadowOpacity: 0.1, shadowRadius: 18, shadowOffset: { width: 0, height: 7 }, elevation: 2 },
  insightHeadingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 26 },
  insightValue: { fontFamily: 'Nunito-ExtraBold', fontSize: 31, lineHeight: 38, color: COLORS.text },
  insightChange: { marginTop: 2, fontFamily: 'Nunito-Regular', fontSize: 16, color: COLORS.text },
  viewDetails: { fontFamily: 'Nunito-SemiBold', fontSize: 17, color: COLORS.text },
  arrowText: { fontSize: 20 },
  rangePillRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 5, marginBottom: 18, borderRadius: 28, backgroundColor: '#eef0f2' },
  rangePill: { minWidth: 42, paddingHorizontal: 7, paddingVertical: 9, alignItems: 'center', borderRadius: 22 },
  rangePillActive: { backgroundColor: COLORS.white, shadowColor: '#85909c', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  rangePillText: { fontFamily: 'Nunito-Regular', fontSize: 15, color: COLORS.text },
  rangePillTextActive: { fontFamily: 'Nunito-SemiBold' },
  chartRow: { flexDirection: 'row', alignItems: 'stretch', marginTop: 2 },
  chartYAxis: { width: 42, height: 250, justifyContent: 'space-between', paddingVertical: 2 },
  chartAxisLabel: { fontFamily: 'Nunito-Regular', fontSize: 13, color: COLORS.muted },
  chartEmpty: { minHeight: 220, alignItems: 'center', justifyContent: 'center' },
  chartEmptyText: { fontFamily: 'Nunito-Regular', fontSize: 14, color: COLORS.lightMuted },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  filterButton: { minHeight: 48, flex: 1, paddingHorizontal: 10, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border },
  filterButtonText: { flexShrink: 1, fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.text, textAlign: 'center' },
  spendingSummary: { minHeight: 140, padding: 18, marginBottom: 18, borderRadius: 32, flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#f4f5f6', shadowColor: '#a7afb9', shadowOpacity: 0.12, shadowRadius: 11, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  spendingSummaryDate: { flex: 1, justifyContent: 'space-between' },
  summaryColumn: { width: 65, alignItems: 'flex-end', justifyContent: 'space-between' },
  summaryMain: { fontFamily: 'Nunito-SemiBold', fontSize: 16, color: COLORS.text },
  summaryHeader: { fontFamily: 'Nunito-SemiBold', fontSize: 15, color: COLORS.text },
  summaryBlue: { fontFamily: 'Nunito-Regular', fontSize: 17, color: '#3f72e5' },
  summarySecondary: { fontFamily: 'Nunito-Regular', fontSize: 15, color: COLORS.lightMuted },
  summaryOver: { fontFamily: 'Nunito-Regular', fontSize: 16, color: COLORS.red },
  summaryRed: { fontFamily: 'Nunito-Regular', fontSize: 16, color: COLORS.red },
  legendRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 18, marginBottom: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 15, height: 15, borderRadius: 8 },
  legendText: { fontFamily: 'Nunito-Regular', fontSize: 15, color: COLORS.muted },
  blueSection: { padding: 23, marginTop: 18, marginHorizontal: -22, borderTopLeftRadius: 54, borderTopRightRadius: 54, backgroundColor: COLORS.paleBlue },
  section: { marginTop: 38 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  sectionTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: 25, color: COLORS.text },
  sectionTitleLight: { color: COLORS.text },
  sectionAction: { fontFamily: 'Nunito-Regular', fontSize: 17, color: COLORS.text },
  sectionActionLight: { color: COLORS.blueDark },
  transactionCard: { padding: 16, marginBottom: 10, borderRadius: 24, backgroundColor: '#f7f9fb', borderWidth: 1, borderColor: COLORS.border },
  transactionTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  transactionCopy: { flex: 1 },
  transactionName: { fontFamily: 'Nunito-SemiBold', fontSize: 19, color: COLORS.text },
  transactionMeta: { marginTop: 3, fontFamily: 'Nunito-Regular', fontSize: 16, color: COLORS.muted },
  transactionAmount: { fontFamily: 'Nunito-SemiBold', fontSize: 18 },
  transactionBottom: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 14 },
  categorySelect: { height: 42, flex: 1, paddingHorizontal: 17, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#f3f6f9' },
  categoryText: { fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.text },
  categoryPlaceholder: { color: COLORS.muted },
  transactionArrow: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.blue },
  transactionArrowText: { fontFamily: 'Nunito-SemiBold', fontSize: 22, color: COLORS.text },
  sectionEmptyText: { paddingVertical: 26, fontFamily: 'Nunito-Regular', fontSize: 15, color: COLORS.muted, textAlign: 'center' },
  budgetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  budgetCard: { width: '48.5%', minHeight: 190, padding: 17, borderRadius: 28, justifyContent: 'space-between', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.blueDark },
  budgetCardBlue: { backgroundColor: COLORS.blue, borderColor: COLORS.blue },
  budgetTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  budgetTitleCopy: { flex: 1 },
  budgetName: { fontFamily: 'Nunito-SemiBold', fontSize: 17, color: COLORS.text },
  budgetAccount: { marginTop: 1, fontFamily: 'Nunito-Regular', fontSize: 14, color: COLORS.muted },
  budgetTextBlue: { color: COLORS.white },
  budgetAmountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  budgetAmount: { flexShrink: 1, fontFamily: 'Nunito-SemiBold', fontSize: 16, color: COLORS.text },
  miniChart: { width: 30, height: 34, alignItems: 'center', justifyContent: 'flex-end', backgroundColor: 'rgba(255,255,255,0.16)' },
  miniChartFill: { width: 25, borderTopLeftRadius: 10, borderTopRightRadius: 10 },
  budgetProgressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  budgetProgressTrack: { height: 6, flex: 1, borderRadius: 3, backgroundColor: '#d7dde3', overflow: 'hidden' },
  budgetProgressTrackBlue: { backgroundColor: 'rgba(255,255,255,0.3)' },
  budgetProgressFill: { height: 6, borderRadius: 3 },
  budgetPercent: { width: 30, fontFamily: 'Nunito-Regular', fontSize: 13, color: COLORS.muted, textAlign: 'right' },
  goalSummary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 15 },
  goalTitle: { fontFamily: 'Nunito-SemiBold', fontSize: 17, color: COLORS.text },
  goalAmount: { marginTop: 1, fontFamily: 'Nunito-Regular', fontSize: 17, color: COLORS.muted },
  goalPercent: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 16, backgroundColor: '#e3f3ed', borderWidth: 1, borderColor: COLORS.green },
  goalPercentText: { fontFamily: 'Nunito-SemiBold', fontSize: 15, color: COLORS.green },
  goalProgressTrack: { height: 5, marginHorizontal: 16, marginTop: 9, borderRadius: 3, backgroundColor: '#d5dbe1', overflow: 'hidden' },
  goalProgressFill: { width: '40%', height: 5, borderRadius: 3, backgroundColor: '#8c98a6' },
  goalRow: { minHeight: 76, marginTop: 14, padding: 12, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#f5f7f9', borderWidth: 1, borderColor: COLORS.border },
  goalIcon: { width: 43, height: 43, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e4ebf1' },
  goalCopy: { flex: 1 },
  goalName: { fontFamily: 'Nunito-SemiBold', fontSize: 16, color: COLORS.text },
  goalLine: { height: 5, marginTop: 9, borderRadius: 3, backgroundColor: '#d5dbe1', overflow: 'hidden' },
  goalLineFill: { width: '0%', height: 5, borderRadius: 3, backgroundColor: COLORS.blue },
  goalRight: { fontFamily: 'Nunito-Regular', fontSize: 15, color: COLORS.muted },
  householdSection: { padding: 24, marginTop: 38, marginHorizontal: -22, borderTopLeftRadius: 54, borderTopRightRadius: 54, backgroundColor: COLORS.paleBlue },
  householdDivider: { height: 1, marginHorizontal: 2, marginBottom: 28, backgroundColor: '#b8d0df' },
  householdMembers: { flexDirection: 'row', alignItems: 'flex-start', gap: 22 },
  householdMember: { width: 75, alignItems: 'center' },
  householdAvatarWrap: { position: 'relative' },
  householdAvatar: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.blue },
  householdInitials: { fontFamily: 'Nunito-SemiBold', fontSize: 20, color: COLORS.white },
  householdName: { maxWidth: 78, marginTop: 9, fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.text, textAlign: 'center' },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 },
  starsText: { fontFamily: 'Nunito-SemiBold', fontSize: 12, color: '#c39100' },
  pendingBadge: { position: 'absolute', right: -3, top: -3, minWidth: 19, height: 19, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: COLORS.red, borderWidth: 2, borderColor: COLORS.paleBlue },
  pendingBadgeText: { fontFamily: 'Inter-Bold', fontSize: 9, color: COLORS.white },
  addFamilyCircle: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#8395a4' },
  addFamilyText: { marginTop: 9, fontFamily: 'Nunito-Regular', fontSize: 14, color: COLORS.muted },
  calendarCard: { padding: 25, marginTop: -1, borderRadius: 34, backgroundColor: COLORS.white, shadowColor: '#687684', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  calendarDateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 17, marginBottom: 20 },
  todayLabel: { fontFamily: 'Nunito-Regular', fontSize: 17, color: COLORS.blue, textAlign: 'center' },
  calendarDate: { marginTop: 1, fontFamily: 'Nunito-SemiBold', fontSize: 17, color: COLORS.text },
  calendarActionWrap: { marginBottom: 13 },
  calendarAction: { height: 47, borderRadius: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: '#f0f4f8', borderWidth: 1, borderColor: COLORS.border },
  calendarActionText: { fontFamily: 'Nunito-SemiBold', fontSize: 17, color: COLORS.text },
  calendarEmpty: { marginTop: 5, fontFamily: 'Nunito-Regular', fontSize: 15, fontStyle: 'italic', color: COLORS.muted },
});
