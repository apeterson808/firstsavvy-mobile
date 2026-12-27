import { useEffect, useMemo, useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Link2,
  PieChart,
  RefreshCw,
  TrendingDown,
  X,
} from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { useProfile } from '@/context/ProfileContext';
import { COLORS } from '@/lib/theme';

const WEB_APP_URL = 'https://first-savvy.vercel.app';
const CHART_LINE = '#52A5CE';
const CHART_PAST = '#94a3b8';
const CATEGORY_COLORS = ['#69add3', '#53b98f', '#ef5960', '#f4d05c', '#4679e8', '#d99ab1', '#8aa6b8'];

type ComparisonKey = 'avg3' | 'avg6' | 'avg12' | 'avgAll' | 'prior';

const COMPARISON_OPTIONS: { value: ComparisonKey; label: string }[] = [
  { value: 'avg3', label: 'Avg (3 mo)' },
  { value: 'avg6', label: 'Avg (6 mo)' },
  { value: 'avg12', label: 'Avg (12 mo)' },
  { value: 'avgAll', label: 'Avg (All time)' },
  { value: 'prior', label: 'Prior month' },
];

const COMPARISON_LABELS: Record<ComparisonKey, string> = {
  avg3: 'Avg (3 mo)',
  avg6: 'Avg (6 mo)',
  avg12: 'Avg (12 mo)',
  avgAll: 'Avg (All time)',
  prior: 'Prior month',
};

interface Transaction {
  id: string;
  description: string | null;
  amount: number | null;
  type: string | null;
  date: string;
  status: string | null;
  category_account_id: string | null;
  bank_account_id: string | null;
}

interface Account {
  id: string;
  display_name: string | null;
  account_type: string | null;
  account_detail: string | null;
  class: string | null;
  current_balance: number | null;
  institution_name: string | null;
  is_active: boolean | null;
}

interface Budget {
  chart_account_id: string;
  allocated_amount: number | null;
  is_active: boolean;
}

interface CategorySummary {
  id: string;
  name: string;
  amount: number;
  budget: number;
  color: string;
}

interface ChartPoint {
  day: number;
  spending: number | null;
  dailySpending: number | null;
  pastSpending: number;
  dailyPastSpending: number;
}

type Picker = 'month' | 'account' | 'comparison' | null;

function currency(value: number): string {
  return `$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function preciseCurrency(value: number): string {
  return `$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function moneyAxis(value: number): string {
  return value >= 1000 ? `$${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k` : `$${Math.round(value)}`;
}

function monthStart(offset: number): Date {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth() - offset, 1);
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function daysInMonthOf(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

function isBankAccount(account: Account): boolean {
  const detail = (account.account_detail ?? account.account_type ?? '').toLowerCase();
  return (
    (account.class === 'asset' && ['checking_account', 'savings_account', 'checking', 'savings', 'cash'].includes(detail)) ||
    (account.class === 'liability' && ['credit_card', 'credit card'].includes(detail))
  );
}

function buildChart(
  transactions: Transaction[],
  accounts: Account[],
  monthOffset: number,
  comparison: ComparisonKey,
  accountId: string
): ChartPoint[] {
  const today = new Date();
  const targetDate = monthStart(monthOffset);
  const lastDay = daysInMonthOf(targetDate);
  const isCurrentMonth = monthOffset === 0;
  const currentDay = isCurrentMonth ? today.getDate() : lastDay;

  const activeAccountIds = accounts.filter((account) => account.is_active !== false).map((account) => account.id);
  const matchesAccount = (transaction: Transaction): boolean =>
    accountId === 'all'
      ? activeAccountIds.includes(transaction.bank_account_id ?? '')
      : transaction.bank_account_id === accountId;

  let comparisonMonths: number[];
  if (comparison === 'avg3') comparisonMonths = [1, 2, 3];
  else if (comparison === 'avg6') comparisonMonths = [1, 2, 3, 4, 5, 6];
  else if (comparison === 'avg12') comparisonMonths = Array.from({ length: 12 }, (_, index) => index + 1);
  else if (comparison === 'prior') comparisonMonths = [1];
  else {
    const monthsSet = new Set<number>();
    transactions.forEach((transaction) => {
      if (!transaction.date || !matchesAccount(transaction)) return;
      const transactionDate = new Date(`${transaction.date.slice(0, 10)}T00:00:00`);
      if (Number.isNaN(transactionDate.getTime())) return;
      const monthsAgo =
        (targetDate.getFullYear() - transactionDate.getFullYear()) * 12 +
        (targetDate.getMonth() - transactionDate.getMonth());
      if (monthsAgo > 0) monthsSet.add(monthsAgo);
    });
    comparisonMonths = Array.from(monthsSet);
  }

  const data: ChartPoint[] = [];
  let cumulative = 0;
  let pastCumulative = 0;

  for (let day = 1; day <= lastDay; day += 1) {
    const dayKey = dateKey(new Date(targetDate.getFullYear(), targetDate.getMonth(), day));
    const daySpending = transactions
      .filter(
        (transaction) =>
          transaction.date === dayKey &&
          transaction.status === 'posted' &&
          transaction.type === 'expense' &&
          matchesAccount(transaction)
      )
      .reduce((sum, transaction) => sum + Math.abs(transaction.amount ?? 0), 0);
    cumulative += daySpending;

    let totalPastDay = 0;
    let validMonthCount = 0;
    for (const monthsAgo of comparisonMonths) {
      const pastDate = new Date(targetDate.getFullYear(), targetDate.getMonth() - monthsAgo, 1);
      if (day > daysInMonthOf(pastDate)) continue;
      const pastDayKey = dateKey(new Date(pastDate.getFullYear(), pastDate.getMonth(), day));
      totalPastDay += transactions
        .filter(
          (transaction) =>
            transaction.date === pastDayKey &&
            transaction.status === 'posted' &&
            transaction.type === 'expense' &&
            matchesAccount(transaction)
        )
        .reduce((sum, transaction) => sum + Math.abs(transaction.amount ?? 0), 0);
      validMonthCount += 1;
    }

    const avgPastDay = validMonthCount > 0 ? totalPastDay / validMonthCount : 0;
    pastCumulative += avgPastDay;

    data.push({
      day,
      spending: day <= currentDay ? cumulative : null,
      dailySpending: day <= currentDay ? daySpending : null,
      pastSpending: pastCumulative,
      dailyPastSpending: avgPastDay,
    });
  }

  return data;
}

export function SpendingPanel() {
  const { activeProfile } = useProfile();
  const { refreshVersion, reportScroll } = useAppNavigation();
  const { width: viewportWidth } = useWindowDimensions();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categoryNames, setCategoryNames] = useState<Record<string, string>>({});
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedAccount, setSelectedAccount] = useState('all');
  const [comparison, setComparison] = useState<ComparisonKey>('avg3');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(): Promise<void> {
    if (!activeProfile?.id) {
      setLoading(false);
      return;
    }

    const [transactionResult, accountResult, budgetResult] = await Promise.all([
      supabase
        .from('transactions')
        .select('id, description, amount, type, date, status, category_account_id, bank_account_id')
        .eq('profile_id', activeProfile.id)
        .order('date', { ascending: false })
        .limit(1000),
      supabase
        .from('user_chart_of_accounts')
        .select('id, display_name, account_type, account_detail, class, current_balance, institution_name, is_active')
        .eq('profile_id', activeProfile.id)
        .eq('is_active', true),
      supabase
        .from('budgets')
        .select('chart_account_id, allocated_amount, is_active')
        .eq('profile_id', activeProfile.id)
        .eq('is_active', true),
    ]);

    if (transactionResult.error || accountResult.error) {
      setError('We could not load your spending data. Please try again.');
    } else {
      setError(null);
      setTransactions((transactionResult.data ?? []) as Transaction[]);
      const accountRows = (accountResult.data ?? []) as Account[];
      setAccounts(accountRows);
      setBudgets((budgetResult.data ?? []) as Budget[]);
      const categoryRows = accountRows.filter((account) => account.class === 'expense');
      setCategoryNames(Object.fromEntries(categoryRows.map((account) => [account.id, account.display_name ?? 'Uncategorized'])));
    }

    setLoading(false);
    setRefreshing(false);
  }

  useEffect(() => {
    void load();
  }, [activeProfile?.id, refreshVersion]);

  const bankAccounts = useMemo(() => accounts.filter(isBankAccount), [accounts]);
  const targetMonth = useMemo(() => monthStart(monthOffset), [monthOffset]);
  const targetMonthKeyValue = monthKey(targetMonth);
  const monthLabel = targetMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const chartData = useMemo(
    () => buildChart(transactions, accounts, monthOffset, comparison, selectedAccount),
    [accounts, comparison, monthOffset, selectedAccount, transactions]
  );

  const visiblePoints = chartData.filter((point) => point.spending !== null);
  const lastPoint = visiblePoints.at(-1) ?? null;
  const totalSpent = lastPoint?.spending ?? 0;
  const comparisonTotal = lastPoint?.pastSpending ?? 0;
  const difference = totalSpent - comparisonTotal;
  const comparisonLabel = COMPARISON_LABELS[comparison];

  const monthTransactions = useMemo(
    () =>
      transactions.filter(
        (transaction) =>
          transaction.type === 'expense' &&
          transaction.status === 'posted' &&
          monthKey(new Date(`${transaction.date.slice(0, 10)}T00:00:00`)) === targetMonthKeyValue &&
          (selectedAccount === 'all' || transaction.bank_account_id === selectedAccount)
      ),
    [selectedAccount, targetMonthKeyValue, transactions]
  );

  const categorySummaries = useMemo<CategorySummary[]>(() => {
    const totals = new Map<string, number>();
    monthTransactions.forEach((transaction) => {
      const id = transaction.category_account_id ?? 'uncategorized';
      totals.set(id, (totals.get(id) ?? 0) + Math.abs(transaction.amount ?? 0));
    });

    return [...totals.entries()]
      .map(([id, amount], index) => ({
        id,
        name: categoryNames[id] ?? (id === 'uncategorized' ? 'Uncategorized' : 'Other'),
        amount,
        budget: budgets.find((budget) => budget.chart_account_id === id)?.allocated_amount ?? 0,
        color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [budgets, categoryNames, monthTransactions]);

  const totalBudget = categorySummaries.reduce((sum, category) => sum + category.budget, 0);
  const filteredTransactions = monthTransactions.filter(
    (transaction) =>
      (selectedDay === null || Number(transaction.date.slice(8, 10)) === selectedDay) &&
      (selectedCategory === null || (transaction.category_account_id ?? 'uncategorized') === selectedCategory)
  );

  const chartWidth = Math.max(280, viewportWidth - 56);
  const chartHeight = 190;
  const plotLeft = 6;
  const plotRight = chartWidth - 40;
  const plotTop = 10;
  const plotBottom = chartHeight - 24;
  const chartMax = Math.max(
    ...chartData.flatMap((point) => [point.spending ?? 0, point.pastSpending]),
    1
  );
  const xFor = (day: number): number => plotLeft + ((day - 1) / Math.max(chartData.length - 1, 1)) * (plotRight - plotLeft);
  const yFor = (value: number): number => plotBottom - (value / chartMax) * (plotBottom - plotTop);

  const gridValues = [0, 0.25, 0.5, 0.75, 1].map((fraction) => chartMax * fraction);
  const xTicks = [1, 5, 10, 15, 20, 25, 30].filter((day) => day <= chartData.length);
  const selectedPoint = selectedDay ? chartData.find((point) => point.day === selectedDay) ?? null : null;
  const readoutPoint = selectedPoint ?? lastPoint;
  const readoutDate = readoutPoint
    ? `${targetMonth.toLocaleDateString('en-US', { month: 'short' })} ${readoutPoint.day}`
    : null;

  const spendingLinePath = visiblePoints
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${xFor(point.day).toFixed(2)} ${yFor(point.spending ?? 0).toFixed(2)}`)
    .join(' ');
  const spendingAreaPath =
    visiblePoints.length > 1
      ? `${spendingLinePath} L ${xFor(visiblePoints.at(-1)!.day).toFixed(2)} ${plotBottom} L ${xFor(visiblePoints[0].day).toFixed(2)} ${plotBottom} Z`
      : '';
  const pastLinePath = chartData
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${xFor(point.day).toFixed(2)} ${yFor(point.pastSpending).toFixed(2)}`)
    .join(' ');

  function selectMonth(nextOffset: number): void {
    setMonthOffset(Math.max(0, Math.min(11, nextOffset)));
    setSelectedDay(null);
    setSelectedCategory(null);
    setPicker(null);
  }

  function openWebAccountLink(): void {
    void Linking.openURL(WEB_APP_URL);
  }

  if (loading) return <View style={styles.loading} />;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      onScroll={(event) => reportScroll(event.nativeEvent.contentOffset.y)}
      scrollEventThrottle={16}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={COLORS.blue} />}
    >
      <View style={styles.titleRow}>
        <View>
          <Text style={styles.eyebrow}>BANKING</Text>
          <Text style={styles.title}>Spending</Text>
        </View>
        <TouchableOpacity style={styles.refreshButton} onPress={() => { setRefreshing(true); void load(); }} accessibilityLabel="Refresh spending data">
          <RefreshCw size={18} color={COLORS.blueDark} />
        </TouchableOpacity>
      </View>

      {error && (
        <View style={styles.errorCard}>
          <AlertCircle size={18} color={COLORS.red} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {bankAccounts.length === 0 && (
        <View style={styles.connectionCard}>
          <View style={styles.connectionIcon}><Link2 size={20} color={COLORS.blueDark} /></View>
          <View style={styles.connectionCopy}>
            <Text style={styles.connectionTitle}>Connect an account</Text>
            <Text style={styles.connectionText}>Link a bank account to bring spending into Savvy.</Text>
          </View>
          <TouchableOpacity style={styles.linkButton} onPress={openWebAccountLink} activeOpacity={0.8}>
            <Text style={styles.linkButtonText}>Connect</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.filterRow}>
        <TouchableOpacity style={styles.filterButton} onPress={() => setPicker('month')} activeOpacity={0.8}>
          <View style={styles.monthArrowWrap}>
            <TouchableOpacity onPress={() => selectMonth(monthOffset + 1)} disabled={monthOffset >= 11} hitSlop={8}>
              <ChevronLeft size={14} color={monthOffset >= 11 ? COLORS.lightMuted : COLORS.blueDark} />
            </TouchableOpacity>
            <Text style={styles.filterText}>{monthLabel}</Text>
            <TouchableOpacity onPress={() => selectMonth(monthOffset - 1)} disabled={monthOffset <= 0} hitSlop={8}>
              <ChevronRight size={14} color={monthOffset <= 0 ? COLORS.lightMuted : COLORS.blueDark} />
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
        <TouchableOpacity style={styles.filterButton} onPress={() => setPicker('account')} activeOpacity={0.8}>
          <Text style={styles.filterText} numberOfLines={1}>{selectedAccount === 'all' ? 'All accounts' : accounts.find((account) => account.id === selectedAccount)?.display_name ?? 'Account'}</Text>
          <ChevronDown size={14} color={COLORS.muted} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.filterButton} onPress={() => setPicker('comparison')} activeOpacity={0.8}>
          <Text style={styles.filterText} numberOfLines={1}>{comparisonLabel}</Text>
          <ChevronDown size={14} color={COLORS.muted} />
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.cardEyebrow}>SPENDING TREND</Text>
            <Text style={styles.cardTitle}>{monthLabel}</Text>
          </View>
          <View style={styles.legend}>
            <View style={styles.legendDot} /><Text style={styles.legendText}>You</Text>
            <View style={styles.legendDotMuted} /><Text style={styles.legendText}>{comparisonLabel}</Text>
          </View>
        </View>
        {chartData.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No spending data</Text>
            <Text style={styles.emptyText}>Spending will appear once transactions are available.</Text>
          </View>
        ) : (
          <>
            <Svg width={chartWidth} height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
              <Defs>
                <LinearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="5%" stopColor={CHART_LINE} stopOpacity={0.3} />
                  <Stop offset="95%" stopColor={CHART_LINE} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              {gridValues.map((value, index) => {
                const y = yFor(value);
                return <Line key={`grid-${index}`} x1={plotLeft} y1={y} x2={plotRight} y2={y} stroke="#e2e8f0" strokeWidth={1} strokeDasharray="3 3" />;
              })}
              {spendingAreaPath !== '' && <Path d={spendingAreaPath} fill="url(#spendGradient)" />}
              <Path d={pastLinePath} stroke={CHART_PAST} strokeWidth={1.5} strokeDasharray="5 5" fill="none" />
              <Path d={spendingLinePath} stroke={CHART_LINE} strokeWidth={2} fill="none" />
              {readoutPoint && readoutPoint.spending !== null && (
                <Circle cx={xFor(readoutPoint.day)} cy={yFor(readoutPoint.spending)} r={4} fill={CHART_LINE} stroke={COLORS.white} strokeWidth={2} />
              )}
              {xTicks.map((day) => (
                <SvgText key={`x-${day}`} x={xFor(day)} y={chartHeight - 8} fontSize={10} fill={COLORS.muted} textAnchor="middle">{day}</SvgText>
              ))}
              {gridValues.map((value, index) => (
                <SvgText key={`y-${index}`} x={chartWidth - 4} y={yFor(value) + 3} fontSize={10} fill={COLORS.muted} textAnchor="end">{moneyAxis(value)}</SvgText>
              ))}
            </Svg>
            <View style={[StyleSheet.absoluteFill, styles.chartTapLayer]} pointerEvents="box-none">
              {chartData.map((point) => {
                const sliceWidth = (plotRight - plotLeft) / Math.max(chartData.length - 1, 1);
                const left = plotLeft + sliceWidth * (point.day - 1) - sliceWidth / 2;
                return (
                  <Pressable
                    key={point.day}
                    style={{ position: 'absolute', left: Math.max(left, 0), width: sliceWidth, top: 0, bottom: 24 }}
                    onPress={() => setSelectedDay(point.day === selectedDay ? null : point.day)}
                    accessibilityLabel={`Select day ${point.day}`}
                  />
                );
              })}
            </View>
            <View style={styles.chartFooter}>
              <Text style={styles.chartFooterText}>{readoutDate ?? 'Tap a day'}</Text>
              <View style={styles.chartFooterValues}>
                <Text style={styles.chartFooterMain}>{preciseCurrency(readoutPoint?.spending ?? 0)}</Text>
                <Text style={styles.chartFooterPast}>{comparisonLabel}: {preciseCurrency(readoutPoint?.pastSpending ?? 0)}</Text>
                <Text style={[styles.chartFooterDiff, { color: difference >= 0 ? COLORS.red : COLORS.green }]}>
                  {difference >= 0 ? '+' : '-'}{preciseCurrency(difference)}
                </Text>
              </View>
            </View>
            {selectedDay !== null && (
              <TouchableOpacity style={styles.clearDayButton} onPress={() => setSelectedDay(null)} activeOpacity={0.8}>
                <Text style={styles.clearDayText}>Clear day filter</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View><Text style={styles.cardEyebrow}>CATEGORIES</Text><Text style={styles.cardTitle}>Where your money went</Text></View>
          <PieChart size={18} color={COLORS.blueDark} />
        </View>
        {categorySummaries.length === 0 ? (
          <View style={styles.emptyCard}><Text style={styles.emptyTitle}>No spending data</Text><Text style={styles.emptyText}>Spending categories will appear after transactions are available.</Text></View>
        ) : (
          <>
            <View style={styles.donutRow}>
              <Svg width={126} height={126} viewBox="0 0 100 100">
                <Circle cx="50" cy="50" r="37" stroke={COLORS.blueSoft} strokeWidth="16" fill="none" />
                {categorySummaries.map((category, index) => {
                  const circumference = 2 * Math.PI * 37;
                  const length = (category.amount / Math.max(totalSpent, 1)) * circumference;
                  const offset = -categorySummaries.slice(0, index).reduce((sum, item) => sum + (item.amount / Math.max(totalSpent, 1)) * circumference, 0);
                  return <Circle key={category.id} cx="50" cy="50" r="37" stroke={category.color} strokeWidth="16" fill="none" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={offset} transform="rotate(-90 50 50)" />;
                })}
              </Svg>
              <View style={styles.donutCenter}><Text style={styles.donutTotal}>{currency(totalSpent)}</Text><Text style={styles.donutLabel}>Spent</Text></View>
            </View>
            <View style={styles.categoryList}>
              {categorySummaries.slice(0, 6).map((category) => (
                <TouchableOpacity key={category.id} style={[styles.categoryRow, selectedCategory === category.id && styles.categoryRowActive]} onPress={() => setSelectedCategory(selectedCategory === category.id ? null : category.id)} activeOpacity={0.75}>
                  <View style={[styles.categoryDot, { backgroundColor: category.color }]} />
                  <Text style={styles.categoryName} numberOfLines={1}>{category.name}</Text>
                  <Text style={styles.categoryAmount}>{currency(category.amount)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}
      </View>

      <View style={styles.activityHeader}>
        <View>
          <Text style={styles.cardEyebrow}>ACTIVITY</Text>
          <Text style={styles.cardTitle}>
            {selectedCategory
              ? categorySummaries.find((category) => category.id === selectedCategory)?.name ?? 'Spending'
              : selectedDay
                ? `${targetMonth.toLocaleDateString('en-US', { month: 'short' })} ${selectedDay}`
                : monthLabel}
          </Text>
        </View>
        {(selectedCategory || selectedDay) && (
          <TouchableOpacity onPress={() => { setSelectedCategory(null); setSelectedDay(null); }}>
            <Text style={styles.clearText}>Clear</Text>
          </TouchableOpacity>
        )}
      </View>
      <View style={styles.activityCard}>
        {filteredTransactions.length === 0 ? (
          <View style={styles.emptyCard}><Text style={styles.emptyTitle}>Nothing to show</Text><Text style={styles.emptyText}>Try another month, account, or category.</Text></View>
        ) : filteredTransactions.slice(0, 12).map((transaction, index) => (
          <View key={transaction.id} style={[styles.transactionRow, index > 0 && styles.transactionBorder]}>
            <View style={styles.transactionIcon}><TrendingDown size={15} color={COLORS.red} /></View>
            <View style={styles.transactionCopy}>
              <Text style={styles.transactionName} numberOfLines={1}>{transaction.description ?? 'Transaction'}</Text>
              <Text style={styles.transactionDate}>{new Date(`${transaction.date.slice(0, 10)}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</Text>
            </View>
            <Text style={styles.transactionAmount}>-{preciseCurrency(Math.abs(transaction.amount ?? 0))}</Text>
          </View>
        ))}
      </View>

      <Modal visible={picker !== null} transparent animationType="fade" onRequestClose={() => setPicker(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setPicker(null)}>
          <Pressable style={styles.modalCard} onPress={(event) => event.stopPropagation()}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{picker === 'month' ? 'Choose month' : picker === 'account' ? 'Choose account' : 'Compare with'}</Text>
              <TouchableOpacity onPress={() => setPicker(null)}><X size={20} color={COLORS.muted} /></TouchableOpacity>
            </View>
            {picker === 'month' && Array.from({ length: 12 }, (_, index) => (
              <TouchableOpacity key={index} style={[styles.optionRow, monthOffset === index && styles.optionRowActive]} onPress={() => selectMonth(index)}>
                <Text style={[styles.optionText, monthOffset === index && styles.optionTextActive]}>{monthStart(index).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Text>
              </TouchableOpacity>
            ))}
            {picker === 'account' && [
              { id: 'all', label: 'All accounts' },
              ...bankAccounts.map((account) => ({ id: account.id, label: account.display_name ?? account.institution_name ?? 'Account' })),
            ].map((option) => (
              <TouchableOpacity key={option.id} style={[styles.optionRow, selectedAccount === option.id && styles.optionRowActive]} onPress={() => { setSelectedAccount(option.id); setSelectedDay(null); setSelectedCategory(null); setPicker(null); }}>
                <Text style={[styles.optionText, selectedAccount === option.id && styles.optionTextActive]}>{option.label}</Text>
              </TouchableOpacity>
            ))}
            {picker === 'comparison' && COMPARISON_OPTIONS.map((option) => (
              <TouchableOpacity key={option.value} style={[styles.optionRow, comparison === option.value && styles.optionRowActive]} onPress={() => { setComparison(option.value); setPicker(null); }}>
                <Text style={[styles.optionText, comparison === option.value && styles.optionTextActive]}>{option.label}</Text>
              </TouchableOpacity>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 108, paddingBottom: 44, gap: 14 },
  loading: { flex: 1, backgroundColor: COLORS.background },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 10, letterSpacing: 1.2, color: COLORS.lightMuted },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 28, lineHeight: 34, color: COLORS.text, marginTop: 2 },
  refreshButton: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border },
  errorCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.errorSoft, borderWidth: 1, borderColor: '#f3c6c8', borderRadius: 14, padding: 12 },
  errorText: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, color: COLORS.red },
  connectionCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.blueSoft, borderWidth: 1, borderColor: COLORS.paleBlue, borderRadius: 16, padding: 12 },
  connectionIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  connectionCopy: { flex: 1 },
  connectionTitle: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.text },
  connectionText: { fontFamily: 'Inter-Regular', fontSize: 11, lineHeight: 16, color: COLORS.muted, marginTop: 2 },
  linkButton: { backgroundColor: COLORS.blueDark, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  linkButtonText: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.white },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterButton: { flex: 1, minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 8, borderRadius: 10, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border },
  monthArrowWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  filterText: { flexShrink: 1, fontFamily: 'Inter-Medium', fontSize: 11, color: COLORS.text, textAlign: 'center' },
  card: { backgroundColor: COLORS.white, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, padding: 15 },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 },
  cardEyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 10, letterSpacing: 1, color: COLORS.lightMuted },
  cardTitle: { fontFamily: 'Nunito-Bold', fontSize: 17, lineHeight: 22, color: COLORS.text, marginTop: 3 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  legendDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: CHART_LINE },
  legendDotMuted: { width: 7, height: 7, borderRadius: 4, backgroundColor: CHART_PAST, marginLeft: 5 },
  legendText: { fontFamily: 'Inter-Regular', fontSize: 9, color: COLORS.muted },
  chartTapLayer: { zIndex: 1 },
  chartFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#eef2f5' },
  chartFooterText: { fontFamily: 'Inter-Medium', fontSize: 12, color: COLORS.muted },
  chartFooterValues: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chartFooterMain: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: CHART_LINE },
  chartFooterPast: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted },
  chartFooterDiff: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  clearDayButton: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: COLORS.blueSoft },
  clearDayText: { fontFamily: 'Inter-SemiBold', fontSize: 11, color: COLORS.blueDark },
  donutRow: { alignItems: 'center', justifyContent: 'center', minHeight: 150, position: 'relative' },
  donutCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  donutTotal: { fontFamily: 'Nunito-ExtraBold', fontSize: 20, color: COLORS.text },
  donutLabel: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.muted, marginTop: 1 },
  categoryList: { marginTop: 4 },
  categoryRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 6, borderRadius: 9 },
  categoryRowActive: { backgroundColor: COLORS.blueSoft },
  categoryDot: { width: 9, height: 9, borderRadius: 5, marginRight: 9 },
  categoryName: { flex: 1, fontFamily: 'Inter-Medium', fontSize: 13, color: COLORS.text },
  categoryAmount: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.text },
  activityHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: 2, marginTop: 2 },
  clearText: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.blueDark, paddingBottom: 3 },
  activityCard: { backgroundColor: COLORS.white, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden' },
  transactionRow: { flexDirection: 'row', alignItems: 'center', padding: 13 },
  transactionBorder: { borderTopWidth: 1, borderTopColor: COLORS.border },
  transactionIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: COLORS.errorSoft, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  transactionCopy: { flex: 1 },
  transactionName: { fontFamily: 'Inter-Medium', fontSize: 13, color: COLORS.text },
  transactionDate: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted, marginTop: 2 },
  transactionAmount: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.red },
  emptyCard: { alignItems: 'center', paddingVertical: 24, paddingHorizontal: 16 },
  emptyTitle: { fontFamily: 'Nunito-Bold', fontSize: 16, color: COLORS.text },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 18, color: COLORS.muted, textAlign: 'center', marginTop: 5 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.35)' },
  modalCard: { backgroundColor: COLORS.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 16, paddingBottom: 28, maxHeight: '78%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontFamily: 'Nunito-Bold', fontSize: 20, color: COLORS.text },
  optionRow: { paddingVertical: 13, paddingHorizontal: 12, borderRadius: 10 },
  optionRowActive: { backgroundColor: COLORS.blueSoft },
  optionText: { fontFamily: 'Inter-Medium', fontSize: 14, color: COLORS.text },
  optionTextActive: { color: COLORS.blueDark, fontFamily: 'Inter-SemiBold' },
});
