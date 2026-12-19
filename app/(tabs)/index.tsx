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
import Svg, { Circle, Polyline } from 'react-native-svg';
import { router } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  CalendarDays,
  ChevronRight,
  CreditCard,
  Flag,
  Star,
  Target,
  Users,
  WalletCards,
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

const COLORS = {
  background: '#eef4fa',
  card: '#ffffff',
  border: '#e3edf5',
  primary: '#0ea5e9',
  teal: '#14b8a6',
  coral: '#fb7185',
  amber: '#f59e0b',
  text: '#0f172a',
  textMuted: '#64748b',
  textSubtle: '#94a3b8',
  success: '#10b981',
  danger: '#ef4444',
};

const RANGE_OPTIONS = [
  { key: '1W', days: 7 },
  { key: '1M', days: 30 },
  { key: '3M', days: 90 },
  { key: '1Y', days: 365 },
] as const;

type RangeKey = (typeof RANGE_OPTIONS)[number]['key'];

const RANGE_LABELS: Record<RangeKey, string> = {
  '1W': '7 days',
  '1M': '30 days',
  '3M': '90 days',
  '1Y': 'year',
};

function currency(value: number, digits = 2): string {
  return `$${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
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

function accountIcon(type: string) {
  if (type === 'credit_card' || type === 'loan') return CreditCard;
  return WalletCards;
}

export default function DashboardScreen() {
  const { user, signOut } = useAuth();
  const { activeProfile } = useProfile();
  const { width } = useWindowDimensions();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [pendingByChild, setPendingByChild] = useState<Record<string, number>>({});
  const [range, setRange] = useState<RangeKey>('1M');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isWide = width >= 900;
  const profileId = activeProfile?.id ?? null;
  const profileName = activeProfile?.display_name ?? '';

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
    if (firstError) {
      setError('We could not load your dashboard. Pull to refresh and try again.');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const loadedTransactions = (txResult.data ?? []) as Transaction[];
    setAccounts((accountResult.data ?? []) as Account[]);
    setTransactions(loadedTransactions);
    setChildren((childResult.data ?? []) as ChildProfile[]);

    const budgetRows = (budgetResult.data ?? []) as {
      id: string;
      custom_name: string | null;
      allocated_amount: string | number;
      chart_account_id: string | null;
      user_chart_of_accounts: { display_name: string } | { display_name: string }[] | null;
    }[];

    const monthStart = new Date();
    monthStart.setDate(1);
    const monthStartKey = monthStart.toISOString().slice(0, 10);
    const monthSpend: Record<string, number> = {};
    for (const tx of loadedTransactions) {
      if (!tx.category_account_id || tx.date < monthStartKey) continue;
      monthSpend[tx.category_account_id] = (monthSpend[tx.category_account_id] ?? 0) + Math.abs(tx.amount);
    }

    setBudgets(
      budgetRows.map((b) => {
        const acct = Array.isArray(b.user_chart_of_accounts)
          ? b.user_chart_of_accounts[0]
          : b.user_chart_of_accounts;
        return {
          id: b.id,
          name: b.custom_name || acct?.display_name || 'Unnamed',
          allocated: parseFloat(String(b.allocated_amount)) || 0,
          spent: monthSpend[b.chart_account_id ?? ''] ?? 0,
        };
      })
    );

    const loadedChildren = (childResult.data ?? []) as ChildProfile[];
    if (loadedChildren.length > 0) {
      const { data: pendingData } = await supabase
        .from('task_completions')
        .select('child_profile_id')
        .in('child_profile_id', loadedChildren.map((child) => child.id))
        .eq('status', 'pending');
      const counts: Record<string, number> = {};
      for (const row of pendingData ?? []) {
        counts[row.child_profile_id] = (counts[row.child_profile_id] ?? 0) + 1;
      }
      setPendingByChild(counts);
    } else {
      setPendingByChild({});
    }

    setLoading(false);
    setRefreshing(false);
  }

  // Net worth series: cumulative transaction flow across the selected range
  const netWorthSeries = useMemo(() => {
    const days = RANGE_OPTIONS.find((r) => r.key === range)?.days ?? 30;
    const start = new Date();
    start.setDate(start.getDate() - days);
    const startKey = start.toISOString().slice(0, 10);

    const byDate = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.date < startKey) continue;
      const signed = tx.type === 'income' ? Math.abs(tx.amount) : -Math.abs(tx.amount);
      byDate.set(tx.date, (byDate.get(tx.date) ?? 0) + signed);
    }

    const sortedDates = [...byDate.keys()].sort();
    const step = days > 120 ? 14 : days > 30 ? 7 : 1;
    const anchors: number[] = [];
    let cursor = 0;
    let running = 0;
    const today = new Date();
    for (let i = days; i >= 0; i -= step) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      while (cursor < sortedDates.length && sortedDates[cursor] <= key) {
        running += byDate.get(sortedDates[cursor]) ?? 0;
        cursor += 1;
      }
      anchors.push(running);
    }
    return anchors;
  }, [range, transactions]);

  const rangeChange = useMemo(() => {
    if (netWorthSeries.length < 2) return 0;
    return netWorthSeries[netWorthSeries.length - 1] - netWorthSeries[0];
  }, [netWorthSeries]);

  const totalBalance = useMemo(
    () =>
      accounts.reduce((sum, account) => {
        if (account.account_type === 'credit_card' || account.account_type === 'loan') {
          return sum - (account.current_balance ?? 0);
        }
        return sum + (account.current_balance ?? 0);
      }, 0),
    [accounts]
  );

  const rangeDays = RANGE_OPTIONS.find((r) => r.key === range)?.days ?? 30;
  const rangeStartKey = new Date(Date.now() - rangeDays * 86400000).toISOString().slice(0, 10);
  const rangeIncome = transactions
    .filter((t) => t.type === 'income' && t.date >= rangeStartKey)
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);
  const rangeSpending = transactions
    .filter((t) => t.type !== 'income' && t.date >= rangeStartKey)
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);

  const totalAllocated = budgets.reduce((s, b) => s + b.allocated, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);

  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const name = profileName ? profileName.split(' ')[0] : 'there';
  const displayName = profileName || 'Your dashboard';

  if (loading) {
    return (
      <View style={styles.loadingCenter}>
        <ActivityIndicator color={COLORS.primary} size="large" />
      </View>
    );
  }

  if (!user || !profileId) {
    return (
      <View style={styles.emptyCenter}>
        <WalletCards size={40} color={COLORS.primary} />
        <Text style={styles.emptyTitle}>No profile yet</Text>
        <Text style={styles.emptyText}>
          Create your first financial profile from the web app, then it will appear here.
        </Text>
      </View>
    );
  }

  const chartWidth = isWide ? 560 : Math.max(220, (width || 375) - 76);
  const chartHeight = 110;
  const seriesMax = Math.max(...netWorthSeries, 0);
  const seriesMin = Math.min(...netWorthSeries, 0);
  const spread = seriesMax - seriesMin || 1;
  const points = netWorthSeries.map((value, index) => {
    const x = (index / Math.max(1, netWorthSeries.length - 1)) * chartWidth;
    const y = chartHeight - ((value - seriesMin) / spread) * (chartHeight - 10) - 5;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const lastPoint = points.length > 0 ? points[points.length - 1].split(',') : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, isWide && styles.contentWide]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={COLORS.primary}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brandOverline}>FIRST</Text>
            <Text style={styles.brandName}>SAVVY</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconButton} onPress={() => router.push('/(tabs)/kids')} activeOpacity={0.8}>
              <Bell size={17} color={COLORS.textMuted} strokeWidth={1.8} />
              {Object.values(pendingByChild).some((count) => count > 0) && <View style={styles.notificationDot} />}
            </TouchableOpacity>
            <TouchableOpacity style={styles.profileButton} onPress={() => void signOut()} activeOpacity={0.8}>
              <Text style={styles.profileInitial}>{initials(displayName).charAt(0) || 'S'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Greeting */}
        <View style={styles.welcomeRow}>
          <View>
            <Text style={styles.welcomeLabel}>{greeting},</Text>
            <Text style={styles.welcomeName}>{name}</Text>
          </View>
          <TouchableOpacity style={styles.signOutButton} onPress={() => void signOut()} activeOpacity={0.8}>
            <Text style={styles.signOutText}>Sign out</Text>
          </TouchableOpacity>
        </View>

        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {/* Net worth card */}
        <View style={styles.netWorthCard}>
          <View style={styles.netWorthTopRow}>
            <View style={styles.netWorthLeft}>
              <Text style={styles.netWorthLabel}>Total net worth</Text>
              <Text style={styles.netWorthValue}>
                {totalBalance < 0 ? '-' : ''}
                {currency(totalBalance)}
              </Text>
            </View>
            <View style={styles.rangeRow}>
              {RANGE_OPTIONS.map((option) => (
                <TouchableOpacity
                  key={option.key}
                  style={[styles.rangeButton, range === option.key && styles.rangeButtonActive]}
                  onPress={() => setRange(option.key)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.rangeText, range === option.key && styles.rangeTextActive]}>{option.key}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={[styles.changeChip, rangeChange >= 0 ? styles.changeUp : styles.changeDown]}>
            <Text style={[styles.changeText, { color: rangeChange >= 0 ? COLORS.success : COLORS.danger }]}>
              {rangeChange >= 0 ? '+' : '-'}
              {currency(rangeChange)} past {RANGE_LABELS[range]}
            </Text>
          </View>
          <View style={styles.chartWrap}>
            {netWorthSeries.length > 1 && (
              <Svg width={chartWidth} height={chartHeight}>
                <Polyline
                  points={points.join(' ')}
                  fill="none"
                  stroke={COLORS.primary}
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {lastPoint && (
                  <Circle cx={Number(lastPoint[0])} cy={Number(lastPoint[1])} r={4} fill={COLORS.primary} />
                )}
              </Svg>
            )}
            {netWorthSeries.length <= 1 && (
              <View style={styles.chartEmpty}>
                <Target size={20} color={COLORS.textSubtle} />
                <Text style={styles.chartEmptyText}>Add transactions in the web app to see your trend.</Text>
              </View>
            )}
          </View>
          <View style={styles.netWorthFooter}>
            <Text style={styles.netWorthCaption}>
              {accounts.length} active {accounts.length === 1 ? 'account' : 'accounts'}
            </Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/accounts')} activeOpacity={0.8}>
              <Text style={styles.netWorthLink}>
                View accounts <ChevronRight size={13} color={COLORS.primary} />
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Income / Spending summaries */}
        <View style={[styles.statRow, isWide && styles.statRowWide]}>
          <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: '#dcf5f1' }]}>
              <ArrowDownLeft size={16} color={COLORS.teal} strokeWidth={2} />
            </View>
            <Text style={styles.statLabel}>Income</Text>
            <Text style={styles.statValue}>{currency(rangeIncome)}</Text>
            <Text style={styles.statRange}>Past {RANGE_LABELS[range]}</Text>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: '#fee9ec' }]}>
              <ArrowUpRight size={16} color={COLORS.coral} strokeWidth={2} />
            </View>
            <Text style={styles.statLabel}>Spending</Text>
            <Text style={styles.statValue}>{currency(rangeSpending)}</Text>
            <Text style={styles.statRange}>Past {RANGE_LABELS[range]}</Text>
          </View>
        </View>

        {/* Recent activity */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardTitle}>Recent activity</Text>
              <Text style={styles.cardSubtitle}>Your latest transactions</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/(tabs)/transactions')} activeOpacity={0.8}>
              <Text style={styles.cardAction}>See all</Text>
            </TouchableOpacity>
          </View>
          {transactions.length > 0
            ? transactions.slice(0, 4).map((transaction) => {
                const isIncome = transaction.type === 'income';
                return (
                  <TouchableOpacity
                    key={transaction.id}
                    style={styles.txRow}
                    onPress={() => router.push('/(tabs)/transactions')}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.txIcon, { backgroundColor: isIncome ? '#dcf5f1' : '#fee9ec' }]}>
                      {isIncome ? (
                        <ArrowDownLeft size={15} color={COLORS.teal} strokeWidth={2} />
                      ) : (
                        <ArrowUpRight size={15} color={COLORS.coral} strokeWidth={2} />
                      )}
                    </View>
                    <View style={styles.txInfo}>
                      <Text style={styles.txDescription} numberOfLines={1}>
                        {transaction.description}
                      </Text>
                      <Text style={styles.txDate}>
                        {new Date(transaction.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </Text>
                    </View>
                    <Text style={[styles.txAmount, { color: isIncome ? COLORS.success : COLORS.text }]}>
                      {isIncome ? '+' : '-'}
                      {currency(transaction.amount)}
                    </Text>
                  </TouchableOpacity>
                );
              })
            : (
              <View style={styles.emptyBlock}>
                <Text style={styles.emptyText}>No recent activity to show.</Text>
              </View>
            )}
        </View>

        {/* Budget progress */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardTitle}>Budgets</Text>
              <Text style={styles.cardSubtitle}>
                {totalAllocated > 0
                  ? `${currency(totalSpent, 0)} of ${currency(totalAllocated, 0)} spent this month`
                  : 'Track spending by category'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/(tabs)/rewards')} activeOpacity={0.8}>
              <Text style={styles.cardAction}>Manage</Text>
            </TouchableOpacity>
          </View>
          {budgets.length > 0
            ? budgets.slice(0, 4).map((budget) => {
                const ratio = budget.allocated > 0 ? Math.min(budget.spent / budget.allocated, 1) : 0;
                const over = budget.allocated > 0 && budget.spent > budget.allocated;
                return (
                  <View key={budget.id} style={styles.budgetRow}>
                    <View style={styles.budgetTop}>
                      <Text style={styles.budgetName} numberOfLines={1}>
                        {budget.name}
                      </Text>
                      <Text style={styles.budgetAmounts}>
                        {currency(budget.spent, 0)}{' '}
                        <Text style={styles.budgetAllocated}>/ {currency(budget.allocated, 0)}</Text>
                      </Text>
                    </View>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          { width: `${ratio * 100}%` as string, backgroundColor: over ? COLORS.danger : COLORS.primary },
                        ]}
                      />
                    </View>
                  </View>
                );
              })
            : (
              <View style={styles.emptyBlock}>
                <Text style={styles.emptyText}>Set up budgets in the Savvy web app to see progress here.</Text>
              </View>
            )}
        </View>

        {/* Goals & planning */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardTitle}>Goals & planning</Text>
              <Text style={styles.cardSubtitle}>Saving targets for your household</Text>
            </View>
          </View>
          <View style={styles.emptyBlock}>
            <Flag size={20} color={COLORS.textSubtle} />
            <Text style={styles.emptyText}>No goals yet. Create one in the web app to track progress here.</Text>
          </View>
        </View>

        {/* Family */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardTitle}>Family</Text>
              <Text style={styles.cardSubtitle}>Keep an eye on everyone's progress</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/(tabs)/profiles')} activeOpacity={0.8}>
              <Text style={styles.cardAction}>Manage</Text>
            </TouchableOpacity>
          </View>
          {children.length > 0 ? (
            <View style={styles.familyRow}>
              {children.map((child) => {
                const childName = child.display_name ?? child.child_name;
                const pendingCount = pendingByChild[child.id] ?? 0;
                return (
                  <TouchableOpacity
                    key={child.id}
                    style={styles.familyMember}
                    onPress={() => router.push(`/(tabs)/kids/${child.id}`)}
                    activeOpacity={0.8}
                  >
                    <View style={styles.familyAvatarWrap}>
                      {child.avatar_url ? (
                        <Image source={{ uri: child.avatar_url }} style={styles.familyAvatarImage} />
                      ) : (
                        <View style={styles.familyAvatar}>
                          <Text style={styles.familyAvatarText}>{childName.charAt(0).toUpperCase()}</Text>
                        </View>
                      )}
                      {pendingCount > 0 && (
                        <View style={styles.pendingBadge}>
                          <Text style={styles.pendingBadgeText}>{pendingCount}</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.familyName} numberOfLines={1}>
                      {childName}
                    </Text>
                    {child.family_role !== 'spouse_partner' && (
                      <View style={styles.starsRow}>
                        <Star size={11} color={COLORS.amber} fill={COLORS.amber} strokeWidth={1.5} />
                        <Text style={styles.starsText}>{child.stars_balance ?? 0}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <TouchableOpacity style={styles.emptyFamily} onPress={() => router.push('/(tabs)/profiles')} activeOpacity={0.8}>
              <Users size={20} color={COLORS.textSubtle} />
              <Text style={styles.emptyText}>Add family members from the Profiles tab.</Text>
              <ChevronRight size={16} color={COLORS.textSubtle} />
            </TouchableOpacity>
          )}
        </View>

        {/* Calendar */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardTitle}>Calendar</Text>
              <Text style={styles.cardSubtitle}>What's coming up</Text>
            </View>
          </View>
          <View style={styles.emptyBlock}>
            <CalendarDays size={20} color={COLORS.textSubtle} />
            <Text style={styles.emptyText}>No upcoming events yet.</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 40 },
  contentWide: { width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: 36 },
  loadingCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.background },
  emptyCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.background, gap: 8, padding: 32 },
  emptyTitle: { fontFamily: 'Nunito-Bold', fontSize: 20, color: COLORS.text },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  brandOverline: { fontFamily: 'Inter-Bold', fontSize: 8, letterSpacing: 2.2, color: COLORS.primary },
  brandName: { fontFamily: 'Nunito-ExtraBold', fontSize: 21, lineHeight: 23, letterSpacing: 0.4, color: COLORS.text },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  notificationDot: { position: 'absolute', top: 8, right: 9, width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.amber },
  profileButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  profileInitial: { fontFamily: 'Inter-Bold', fontSize: 14, color: '#ffffff' },
  welcomeRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 18 },
  welcomeLabel: { fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.textMuted, marginBottom: 3 },
  welcomeName: { fontFamily: 'Nunito-ExtraBold', fontSize: 26, lineHeight: 30, color: COLORS.text },
  signOutButton: { alignItems: 'center', justifyContent: 'center', paddingBottom: 4, paddingHorizontal: 4 },
  signOutText: { fontFamily: 'Inter-Medium', fontSize: 12, color: COLORS.textMuted },
  errorBanner: { marginBottom: 16, padding: 12, borderRadius: 12, backgroundColor: '#fee9ec', borderWidth: 1, borderColor: '#fecdd3' },
  errorText: { fontFamily: 'Inter-Medium', fontSize: 12, lineHeight: 18, color: '#be123c' },
  netWorthCard: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#0f172a',
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  netWorthTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  netWorthLeft: { flexShrink: 1 },
  netWorthLabel: { fontFamily: 'Inter-Medium', fontSize: 12, color: COLORS.textMuted, marginBottom: 6 },
  netWorthValue: { fontFamily: 'Nunito-ExtraBold', fontSize: 30, lineHeight: 36, color: COLORS.text, letterSpacing: -0.5 },
  rangeRow: { flexDirection: 'row', gap: 4 },
  rangeButton: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 9, backgroundColor: '#f1f5f9' },
  rangeButtonActive: { backgroundColor: COLORS.primary },
  rangeText: { fontFamily: 'Inter-SemiBold', fontSize: 10, color: COLORS.textMuted },
  rangeTextActive: { color: '#ffffff' },
  changeChip: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, marginTop: 8 },
  changeUp: { backgroundColor: '#dcf5f1' },
  changeDown: { backgroundColor: '#fee9ec' },
  changeText: { fontFamily: 'Inter-SemiBold', fontSize: 11 },
  chartWrap: { marginTop: 14, alignItems: 'center' },
  chartEmpty: { alignItems: 'center', gap: 6, paddingVertical: 20 },
  chartEmptyText: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.textSubtle, textAlign: 'center' },
  netWorthFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  netWorthCaption: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.textSubtle },
  netWorthLink: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.primary },
  statRow: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  statRowWide: { maxWidth: 600 },
  statCard: { flex: 1, padding: 14, borderRadius: 16, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  statIcon: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', borderRadius: 9, marginBottom: 10 },
  statLabel: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.textMuted, marginBottom: 4 },
  statValue: { fontFamily: 'Nunito-Bold', fontSize: 18, color: COLORS.text },
  statRange: { fontFamily: 'Inter-Regular', fontSize: 10, color: COLORS.textSubtle, marginTop: 4 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#0f172a',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 10 },
  cardTitle: { fontFamily: 'Nunito-Bold', fontSize: 16, color: COLORS.text },
  cardSubtitle: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.textSubtle, marginTop: 2 },
  cardAction: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.primary, paddingTop: 3 },
  txRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderTopWidth: 1, borderTopColor: COLORS.border },
  txIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: 10, marginRight: 11 },
  txInfo: { flex: 1, marginRight: 8 },
  txDescription: { fontFamily: 'Inter-Medium', fontSize: 13, color: COLORS.text },
  txDate: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.textSubtle, marginTop: 2 },
  txAmount: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  budgetRow: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  budgetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  budgetName: { fontFamily: 'Inter-Medium', fontSize: 13, color: COLORS.text, flex: 1, marginRight: 8 },
  budgetAmounts: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.text },
  budgetAllocated: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.textSubtle },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: '#eef4fa', overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  familyRow: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 18 },
  familyMember: { width: 70, alignItems: 'center' },
  familyAvatarWrap: { position: 'relative', marginBottom: 7 },
  familyAvatar: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 25, backgroundColor: COLORS.primary },
  familyAvatarImage: { width: 50, height: 50, borderRadius: 25 },
  familyAvatarText: { fontFamily: 'Nunito-Bold', fontSize: 19, color: '#ffffff' },
  familyName: { maxWidth: 70, fontFamily: 'Inter-Medium', fontSize: 11, color: COLORS.text, textAlign: 'center' },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 },
  starsText: { fontFamily: 'Inter-SemiBold', fontSize: 11, color: COLORS.amber },
  pendingBadge: {
    position: 'absolute',
    right: -4,
    top: -4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: COLORS.danger,
    borderWidth: 2,
    borderColor: COLORS.card,
  },
  pendingBadgeText: { fontFamily: 'Inter-Bold', fontSize: 9, color: '#ffffff' },
  emptyBlock: { minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyFamily: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.textSubtle, textAlign: 'center' },
});
