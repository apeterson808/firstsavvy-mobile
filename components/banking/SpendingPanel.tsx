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
import Svg, { Circle, Path } from 'react-native-svg';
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
const CATEGORY_COLORS = ['#69add3', '#53b98f', '#ef5960', '#f4d05c', '#4679e8', '#d99ab1', '#8aa6b8'];
const COMPARISON_OPTIONS = [
  { value: 3, label: '3-month average' },
  { value: 6, label: '6-month average' },
  { value: 12, label: '12-month average' },
] as const;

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

interface DailyPoint {
  day: number;
  current: number;
  comparison: number;
}

type Picker = 'month' | 'account' | 'comparison' | null;

function currency(value: number): string {
  return `$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function preciseCurrency(value: number): string {
  return `${value < 0 ? '-' : ''}$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function monthStart(offset: number): Date {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth() - offset, 1);
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function transactionDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00`);
}

function isExpense(transaction: Transaction): boolean {
  const type = (transaction.type ?? '').toLowerCase();
  return type !== 'income' && type !== 'deposit' && type !== 'transfer';
}

function isBankAccount(account: Account): boolean {
  const detail = (account.account_detail ?? account.account_type ?? '').toLowerCase();
  return (
    (account.class === 'asset' && ['checking_account', 'savings_account', 'checking', 'savings', 'cash'].includes(detail)) ||
    (account.class === 'liability' && ['credit_card', 'credit card'].includes(detail))
  );
}

function linePath(points: { value: number; day: number }[], width: number, height: number, maxValue: number): string {
  const left = 8;
  const right = width - 8;
  const top = 12;
  const bottom = height - 16;
  return points
    .map((point, index) => {
      const x = left + ((point.day - 1) / Math.max(points.length - 1, 1)) * (right - left);
      const y = bottom - (point.value / Math.max(maxValue, 1)) * (bottom - top);
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
    })
    .join(' ');
}

function areaPath(points: { value: number; day: number }[], width: number, height: number, maxValue: number): string {
  if (points.length === 0) return '';
  const line = linePath(points, width, height, maxValue);
  const left = 8;
  const right = width - 8;
  const bottom = height - 16;
  return `${line} L ${right} ${bottom} L ${left} ${bottom} Z`;
}

export function SpendingPanel() {
  const { activeProfile } = useProfile();
  const { refreshVersion } = useAppNavigation();
  const { width: viewportWidth } = useWindowDimensions();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categoryNames, setCategoryNames] = useState<Record<string, string>>({});
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedAccount, setSelectedAccount] = useState('all');
  const [comparisonMonths, setComparisonMonths] = useState(3);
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
        .select('id, display_name, account_type, account_detail, class, current_balance, institution_name')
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
  const targetMonthKey = monthKey(targetMonth);
  const monthLabel = targetMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const monthTransactions = useMemo(
    () => transactions.filter((transaction) => {
      if (!isExpense(transaction)) return false;
      if (monthKey(transactionDate(transaction.date)) !== targetMonthKey) return false;
      return selectedAccount === 'all' || transaction.bank_account_id === selectedAccount;
    }),
    [selectedAccount, targetMonthKey, transactions]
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

  const totalSpent = monthTransactions.reduce((sum, transaction) => sum + Math.abs(transaction.amount ?? 0), 0);
  const totalBudget = categorySummaries.reduce((sum, category) => sum + category.budget, 0);
  const filteredTransactions = monthTransactions.filter((transaction) =>
    selectedCategory === null || (transaction.category_account_id ?? 'uncategorized') === selectedCategory
  );

  const dailyPoints = useMemo<DailyPoint[]>(() => {
    const daysInMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate();
    const currentByDay = new Map<number, number>();
    monthTransactions.forEach((transaction) => {
      const day = transactionDate(transaction.date).getDate();
      currentByDay.set(day, (currentByDay.get(day) ?? 0) + Math.abs(transaction.amount ?? 0));
    });

    const comparisonTotals = Array.from({ length: comparisonMonths }, (_, index) => {
      const comparisonDate = new Date(targetMonth.getFullYear(), targetMonth.getMonth() - index - 1, 1);
      const key = monthKey(comparisonDate);
      return transactions
        .filter((transaction) => {
          if (!isExpense(transaction)) return false;
          if (monthKey(transactionDate(transaction.date)) !== key) return false;
          return selectedAccount === 'all' || transaction.bank_account_id === selectedAccount;
        })
        .reduce((sum, transaction) => sum + Math.abs(transaction.amount ?? 0), 0);
    });

    let currentTotal = 0;
    let comparisonTotal = 0;
    return Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      currentTotal += currentByDay.get(day) ?? 0;
      comparisonTotal = comparisonTotals.length > 0
        ? comparisonTotals.reduce((sum, total) => sum + total, 0) / comparisonTotals.length * (day / daysInMonth)
        : 0;
      return { day, current: currentTotal, comparison: comparisonTotal };
    });
  }, [comparisonMonths, monthTransactions, selectedAccount, targetMonth, transactions]);

  const comparisonTotal = dailyPoints.at(-1)?.comparison ?? 0;
  const comparisonDifference = totalSpent - comparisonTotal;
  const chartWidth = Math.max(280, viewportWidth - 56);
  const chartHeight = 190;
  const chartMax = Math.max(...dailyPoints.flatMap((point) => [point.current, point.comparison]), 1);
  const selectedDayPoint = selectedDay ? dailyPoints.find((point) => point.day === selectedDay) : null;
  const comparisonLabel = COMPARISON_OPTIONS.find((option) => option.value === comparisonMonths)?.label ?? '3-month average';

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
      </View>
      <TouchableOpacity style={styles.comparisonButton} onPress={() => setPicker('comparison')} activeOpacity={0.8}>
        <Text style={styles.comparisonText}>Compared with {comparisonLabel.toLowerCase()}</Text>
        <ChevronDown size={14} color={COLORS.muted} />
      </TouchableOpacity>

      <View style={styles.summaryCard}>
        <View style={styles.summaryTopRow}>
          <View>
            <Text style={styles.cardEyebrow}>TOTAL SPENT</Text>
            <Text style={styles.totalValue}>{currency(totalSpent)}</Text>
          </View>
          <View style={styles.summaryTrend}>
            <TrendingDown size={16} color={comparisonDifference <= 0 ? COLORS.green : COLORS.red} />
            <Text style={[styles.trendText, { color: comparisonDifference <= 0 ? COLORS.green : COLORS.red }]}>
              {comparisonDifference <= 0 ? 'Below' : 'Above'} average
            </Text>
          </View>
        </View>
        <Text style={styles.summaryMeta}>{preciseCurrency(Math.abs(comparisonDifference))} {comparisonDifference <= 0 ? 'less' : 'more'} than the comparison period</Text>
        {totalBudget > 0 && (
          <View style={styles.budgetBlock}>
            <View style={styles.budgetHeader}>
              <Text style={styles.budgetLabel}>Budget progress</Text>
              <Text style={styles.budgetValue}>{Math.round((totalSpent / totalBudget) * 100)}%</Text>
            </View>
            <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.min((totalSpent / totalBudget) * 100, 100)}%` }]} /></View>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.cardEyebrow}>SPENDING TREND</Text>
            <Text style={styles.cardTitle}>{selectedDayPoint ? `${monthLabel} ${selectedDayPoint.day}` : 'Cumulative spending'}</Text>
          </View>
          <View style={styles.legend}><View style={styles.legendDot} /><Text style={styles.legendText}>You</Text><View style={styles.legendDotMuted} /><Text style={styles.legendText}>Average</Text></View>
        </View>
        <Svg width={chartWidth} height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
          <Path d={areaPath(dailyPoints.map((point) => ({ day: point.day, value: point.current })), chartWidth, chartHeight, chartMax)} fill={COLORS.blueSoft} opacity={0.65} />
          <Path d={linePath(dailyPoints.map((point) => ({ day: point.day, value: point.comparison })), chartWidth, chartHeight, chartMax)} stroke={COLORS.lightMuted} strokeWidth={2} strokeDasharray="5 5" fill="none" />
          <Path d={linePath(dailyPoints.map((point) => ({ day: point.day, value: point.current })), chartWidth, chartHeight, chartMax)} stroke={COLORS.blue} strokeWidth={3} fill="none" />
          {dailyPoints.map((point) => {
            const x = 8 + ((point.day - 1) / Math.max(dailyPoints.length - 1, 1)) * (chartWidth - 16);
            const y = chartHeight - 16 - (point.current / Math.max(chartMax, 1)) * (chartHeight - 28);
            return <Circle key={point.day} cx={x} cy={y} r={selectedDay === point.day ? 5 : 2.5} fill={COLORS.white} stroke={COLORS.blue} strokeWidth={2} />;
          })}
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.chartTapLayer]} pointerEvents="box-none">
          {dailyPoints.map((point) => {
            const sliceWidth = chartWidth / dailyPoints.length;
            return <Pressable key={point.day} style={{ position: 'absolute', left: sliceWidth * (point.day - 1), width: sliceWidth, height: '100%' }} onPress={() => setSelectedDay(point.day)} accessibilityLabel={`Select day ${point.day}`} />;
          })}
        </View>
        <View style={styles.chartFooter}>
          <Text style={styles.chartFooterText}>Tap a day to inspect spending</Text>
          <Text style={styles.chartFooterValue}>{currency(selectedDayPoint?.current ?? totalSpent)}</Text>
        </View>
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
                  return <Circle key={category.id} cx="50" cy="50" r="37" stroke={category.color} strokeWidth="16" fill="none" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={offset} rotation="-90" origin="50, 50" />;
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
        <View><Text style={styles.cardEyebrow}>ACTIVITY</Text><Text style={styles.cardTitle}>{selectedCategory ? categorySummaries.find((category) => category.id === selectedCategory)?.name : 'Recent spending'}</Text></View>
        {selectedCategory && <TouchableOpacity onPress={() => setSelectedCategory(null)}><Text style={styles.clearText}>Clear</Text></TouchableOpacity>}
      </View>
      <View style={styles.activityCard}>
        {filteredTransactions.length === 0 ? (
          <View style={styles.emptyCard}><Text style={styles.emptyTitle}>Nothing to show</Text><Text style={styles.emptyText}>Try another month, account, or category.</Text></View>
        ) : filteredTransactions.slice(0, 12).map((transaction, index) => (
          <View key={transaction.id} style={[styles.transactionRow, index > 0 && styles.transactionBorder]}>
            <View style={styles.transactionIcon}><TrendingDown size={15} color={COLORS.red} /></View>
            <View style={styles.transactionCopy}><Text style={styles.transactionName} numberOfLines={1}>{transaction.description ?? 'Transaction'}</Text><Text style={styles.transactionDate}>{transactionDate(transaction.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</Text></View>
            <Text style={styles.transactionAmount}>-{preciseCurrency(Math.abs(transaction.amount ?? 0))}</Text>
          </View>
        ))}
      </View>

      <Modal visible={picker !== null} transparent animationType="fade" onRequestClose={() => setPicker(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setPicker(null)}>
          <Pressable style={styles.modalCard} onPress={(event) => event.stopPropagation()}>
            <View style={styles.modalHeader}><Text style={styles.modalTitle}>{picker === 'month' ? 'Choose month' : picker === 'account' ? 'Choose account' : 'Choose comparison'}</Text><TouchableOpacity onPress={() => setPicker(null)}><X size={20} color={COLORS.muted} /></TouchableOpacity></View>
            {picker === 'month' && Array.from({ length: 12 }, (_, index) => (
              <TouchableOpacity key={index} style={[styles.optionRow, monthOffset === index && styles.optionRowActive]} onPress={() => selectMonth(index)}><Text style={[styles.optionText, monthOffset === index && styles.optionTextActive]}>{monthStart(index).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</Text></TouchableOpacity>
            ))}
            {picker === 'account' && [
              { id: 'all', label: 'All accounts' },
              ...bankAccounts.map((account) => ({ id: account.id, label: account.display_name ?? account.institution_name ?? 'Account' })),
            ].map((option) => (
              <TouchableOpacity key={option.id} style={[styles.optionRow, selectedAccount === option.id && styles.optionRowActive]} onPress={() => { setSelectedAccount(option.id); setSelectedDay(null); setSelectedCategory(null); setPicker(null); }}><Text style={[styles.optionText, selectedAccount === option.id && styles.optionTextActive]}>{option.label}</Text></TouchableOpacity>
            ))}
            {picker === 'comparison' && COMPARISON_OPTIONS.map((option) => (
              <TouchableOpacity key={option.value} style={[styles.optionRow, comparisonMonths === option.value && styles.optionRowActive]} onPress={() => { setComparisonMonths(option.value); setPicker(null); }}><Text style={[styles.optionText, comparisonMonths === option.value && styles.optionTextActive]}>{option.label}</Text></TouchableOpacity>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 44, gap: 14 },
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
  filterButton: { flex: 1, minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, paddingHorizontal: 10, borderRadius: 10, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border },
  monthArrowWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  filterText: { flex: 1, fontFamily: 'Inter-Medium', fontSize: 11, color: COLORS.text, textAlign: 'center' },
  comparisonButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 2 },
  comparisonText: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.muted },
  summaryCard: { backgroundColor: COLORS.blueDark, borderRadius: 20, padding: 18 },
  summaryTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  cardEyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 10, letterSpacing: 1, color: COLORS.lightMuted },
  totalValue: { fontFamily: 'Nunito-ExtraBold', fontSize: 32, lineHeight: 38, color: COLORS.white, marginTop: 5 },
  summaryTrend: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8 },
  trendText: { fontFamily: 'Inter-SemiBold', fontSize: 10 },
  summaryMeta: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.sidebarMuted, marginTop: 6 },
  budgetBlock: { marginTop: 18 },
  budgetHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  budgetLabel: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.sidebarMuted },
  budgetValue: { fontFamily: 'Inter-SemiBold', fontSize: 11, color: COLORS.white },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4, backgroundColor: COLORS.green },
  card: { backgroundColor: COLORS.white, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, padding: 15 },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 },
  cardTitle: { fontFamily: 'Nunito-Bold', fontSize: 17, lineHeight: 22, color: COLORS.text, marginTop: 3 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  legendDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.blue },
  legendDotMuted: { width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.lightMuted, marginLeft: 5 },
  legendText: { fontFamily: 'Inter-Regular', fontSize: 9, color: COLORS.muted },
  chartFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: -2 },
  chartTapLayer: { zIndex: 1 },
  chartFooterText: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted },
  chartFooterValue: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.blueDark },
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
