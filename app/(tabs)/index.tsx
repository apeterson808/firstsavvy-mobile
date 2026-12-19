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
import { router } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  ChevronRight,
  CreditCard,
  LogOut,
  Star,
  Users,
  WalletCards,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useProfile } from '@/context/ProfileContext';

interface Account {
  id: string;
  display_name: string;
  account_type: string;
  current_balance: number;
  color: string | null;
  icon: string | null;
}

interface Transaction {
  id: string;
  description: string;
  amount: number;
  type: string;
  date: string;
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
  background: '#0d1628',
  surface: '#17253b',
  surfaceRaised: '#1d2d46',
  surfaceMuted: '#223550',
  border: '#2a3d5c',
  primary: '#4b7ff2',
  primarySoft: '#93b5ff',
  text: '#f5f7fb',
  textMuted: '#9aaac1',
  textSubtle: '#687c9b',
  success: '#62d6c0',
  warning: '#f3c75b',
  danger: '#ff6e73',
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
    .map(part => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function accountTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    checking: 'Checking',
    savings: 'Savings',
    credit_card: 'Credit card',
    loan: 'Loan',
    investment: 'Investment',
    cash: 'Cash',
  };
  return labels[type] ?? type;
}

function accountIcon(type: string) {
  if (type === 'credit_card' || type === 'loan') return CreditCard;
  return WalletCards;
}

export default function DashboardScreen() {
  const { profile, user, signOut } = useAuth();
  const { activeProfile } = useProfile();
  const workingProfile = activeProfile ?? profile;
  const { width } = useWindowDimensions();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [pendingByChild, setPendingByChild] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isWide = width >= 900;

  useEffect(() => {
    void load();
  }, [workingProfile?.id, user?.id]);

  async function load(): Promise<void> {
    if (!workingProfile || !user) {
      setLoading(false);
      return;
    }

    setError(null);
    const [accountResult, transactionResult, childResult] = await Promise.all([
      supabase
        .from('user_chart_of_accounts')
        .select('id, display_name, account_type, current_balance, color, icon')
        .eq('profile_id', workingProfile.id)
        .eq('is_active', true)
        .order('current_balance', { ascending: false })
        .limit(5),
      supabase
        .from('transactions')
        .select('id, description, amount, type, date')
        .eq('user_id', user.id)
        .order('date', { ascending: false })
        .limit(5),
      supabase
        .from('child_profiles')
        .select('id, display_name, child_name, stars_balance, avatar_url, family_role')
        .eq('parent_profile_id', workingProfile.id)
        .eq('is_active', true),
    ]);

    const firstError = accountResult.error ?? transactionResult.error ?? childResult.error;
    if (firstError) {
      setError('We could not load your latest dashboard information. Pull to refresh and try again.');
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const loadedChildren = childResult.data ?? [];
    setAccounts(accountResult.data ?? []);
    setTransactions(transactionResult.data ?? []);
    setChildren(loadedChildren);

    if (loadedChildren.length > 0) {
      const { data: pendingData, error: pendingError } = await supabase
        .from('task_completions')
        .select('child_profile_id')
        .in('child_profile_id', loadedChildren.map(child => child.id))
        .eq('status', 'pending');

      if (pendingError) {
        setError('Some family activity could not be loaded. Pull to refresh and try again.');
      }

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

  const totalBalance = useMemo(
    () => accounts.reduce((sum, account) => {
      if (account.account_type === 'credit_card' || account.account_type === 'loan') {
        return sum - (account.current_balance ?? 0);
      }
      return sum + (account.current_balance ?? 0);
    }, 0),
    [accounts]
  );

  const incomeTotal = useMemo(
    () => transactions.filter(transaction => transaction.type === 'income').reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0),
    [transactions]
  );

  const spendingTotal = useMemo(
    () => transactions.filter(transaction => transaction.type !== 'income').reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0),
    [transactions]
  );

  const name = workingProfile?.display_name?.split(' ')[0] ?? 'there';
  const displayName = workingProfile?.display_name ?? 'Your dashboard';
  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';

  if (loading) {
    return (
      <View style={styles.loadingCenter}>
        <ActivityIndicator color={COLORS.primarySoft} size="large" />
      </View>
    );
  }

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
            tintColor={COLORS.primarySoft}
          />
        }
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.brandMark}>
            <Text style={styles.brandOverline}>FIRST</Text>
            <Text style={styles.brandName}>SAVVY</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconButton} onPress={() => router.push('/(tabs)/kids')} activeOpacity={0.8}>
              <Bell size={18} color={COLORS.textMuted} strokeWidth={1.8} />
              {Object.values(pendingByChild).some(count => count > 0) && <View style={styles.notificationDot} />}
            </TouchableOpacity>
            <TouchableOpacity style={styles.profileButton} onPress={() => void signOut()} activeOpacity={0.8}>
              <Text style={styles.profileInitial}>{initials(displayName).charAt(0) || 'S'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.welcomeRow}>
          <View>
            <Text style={styles.welcomeLabel}>{greeting},</Text>
            <Text style={styles.welcomeName}>{name}</Text>
          </View>
          <TouchableOpacity style={styles.signOutButton} onPress={() => void signOut()} activeOpacity={0.8}>
            <LogOut size={14} color={COLORS.textMuted} strokeWidth={1.8} />
            <Text style={styles.signOutText}>Sign out</Text>
          </TouchableOpacity>
        </View>

        {error && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <LinearGradient colors={['#31568b', '#203b64']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.balanceCard}>
          <View style={styles.balanceCardTop}>
            <View>
              <Text style={styles.balanceLabel}>Total net worth</Text>
              <Text style={styles.balanceValue}>{totalBalance < 0 ? '-' : ''}{currency(totalBalance)}</Text>
            </View>
            <View style={styles.balanceIcon}>
              <WalletCards size={22} color="#dce8ff" strokeWidth={1.7} />
            </View>
          </View>
          <View style={styles.balanceFooter}>
            <Text style={styles.balanceCaption}>{accounts.length} active {accounts.length === 1 ? 'account' : 'accounts'}</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/accounts')} activeOpacity={0.8}>
              <Text style={styles.balanceLink}>View accounts <ChevronRight size={13} color="#dce8ff" /></Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        <View style={[styles.statRow, isWide && styles.statRowWide]}>
          <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: '#163e3a' }]}>
              <ArrowDownLeft size={17} color={COLORS.success} strokeWidth={2} />
            </View>
            <Text style={styles.statLabel}>Recent income</Text>
            <Text style={styles.statValue}>{currency(incomeTotal)}</Text>
          </View>
          <View style={styles.statCard}>
            <View style={[styles.statIcon, { backgroundColor: '#42252e' }]}>
              <ArrowUpRight size={17} color={COLORS.danger} strokeWidth={2} />
            </View>
            <Text style={styles.statLabel}>Recent spending</Text>
            <Text style={styles.statValue}>{currency(spendingTotal)}</Text>
          </View>
        </View>

        <View style={[styles.sectionGrid, isWide && styles.sectionGridWide]}>
          <View style={[styles.sectionCard, isWide && styles.sectionCardWide]}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Accounts</Text>
                <Text style={styles.sectionSubtitle}>Your connected accounts</Text>
              </View>
              <TouchableOpacity onPress={() => router.push('/(tabs)/accounts')} activeOpacity={0.8}>
                <Text style={styles.sectionAction}>Manage</Text>
              </TouchableOpacity>
            </View>
            {accounts.length > 0 ? accounts.slice(0, 3).map(account => {
              const AccountIcon = accountIcon(account.account_type);
              const accountColor = account.color ?? COLORS.primary;
              return (
                <TouchableOpacity key={account.id} style={styles.accountRow} onPress={() => router.push('/(tabs)/accounts')} activeOpacity={0.8}>
                  <View style={[styles.accountIcon, { backgroundColor: `${accountColor}22` }]}>
                    <AccountIcon size={17} color={accountColor} strokeWidth={1.9} />
                  </View>
                  <View style={styles.accountInfo}>
                    <Text style={styles.accountName} numberOfLines={1}>{account.display_name}</Text>
                    <Text style={styles.accountType}>{accountTypeLabel(account.account_type)}</Text>
                  </View>
                  <Text style={[styles.accountBalance, account.current_balance < 0 && styles.negative]}>
                    {account.current_balance < 0 ? '-' : ''}{currency(account.current_balance)}
                  </Text>
                </TouchableOpacity>
              );
            }) : (
              <View style={styles.emptyBlock}>
                <CreditCard size={22} color={COLORS.textSubtle} />
                <Text style={styles.emptyText}>No accounts connected yet.</Text>
              </View>
            )}
          </View>

          <View style={[styles.sectionCard, isWide && styles.sectionCardWide]}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Recent activity</Text>
                <Text style={styles.sectionSubtitle}>Your latest transactions</Text>
              </View>
              <TouchableOpacity onPress={() => router.push('/(tabs)/transactions')} activeOpacity={0.8}>
                <Text style={styles.sectionAction}>See all</Text>
              </TouchableOpacity>
            </View>
            {transactions.length > 0 ? transactions.slice(0, 4).map(transaction => {
              const isIncome = transaction.type === 'income';
              return (
                <TouchableOpacity key={transaction.id} style={styles.transactionRow} onPress={() => router.push('/(tabs)/transactions')} activeOpacity={0.8}>
                  <View style={[styles.transactionIcon, { backgroundColor: isIncome ? '#163e3a' : '#42252e' }]}>
                    {isIncome
                      ? <ArrowDownLeft size={16} color={COLORS.success} strokeWidth={2} />
                      : <ArrowUpRight size={16} color={COLORS.danger} strokeWidth={2} />}
                  </View>
                  <View style={styles.transactionInfo}>
                    <Text style={styles.transactionDescription} numberOfLines={1}>{transaction.description}</Text>
                    <Text style={styles.transactionDate}>{new Date(transaction.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</Text>
                  </View>
                  <Text style={[styles.transactionAmount, isIncome ? styles.positive : styles.negative]}>
                    {isIncome ? '+' : '-'}{currency(transaction.amount)}
                  </Text>
                </TouchableOpacity>
              );
            }) : (
              <View style={styles.emptyBlock}>
                <Text style={styles.emptyText}>No recent activity to show.</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionTitle}>Family</Text>
              <Text style={styles.sectionSubtitle}>Keep an eye on everyone’s progress</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/(tabs)/kids')} activeOpacity={0.8}>
              <Text style={styles.sectionAction}>Manage</Text>
            </TouchableOpacity>
          </View>
          {children.length > 0 ? (
            <View style={styles.familyRow}>
              {children.map(child => {
                const childName = child.display_name ?? child.child_name;
                const pendingCount = pendingByChild[child.id] ?? 0;
                return (
                  <TouchableOpacity key={child.id} style={styles.familyMember} onPress={() => router.push(`/(tabs)/kids/${child.id}`)} activeOpacity={0.8}>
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
                    <Text style={styles.familyName} numberOfLines={1}>{childName}</Text>
                    {child.family_role !== 'spouse_partner' && (
                      <View style={styles.starsRow}>
                        <Star size={11} color={COLORS.warning} fill={COLORS.warning} strokeWidth={1.5} />
                        <Text style={styles.starsText}>{child.stars_balance ?? 0}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <TouchableOpacity style={styles.emptyFamily} onPress={() => router.push('/(tabs)/kids')} activeOpacity={0.8}>
              <Users size={20} color={COLORS.textSubtle} />
              <Text style={styles.emptyText}>Add family members to start tracking progress.</Text>
              <ChevronRight size={16} color={COLORS.textSubtle} />
            </TouchableOpacity>
          )}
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 },
  brandMark: { gap: 0 },
  brandOverline: { fontFamily: 'Inter-Bold', fontSize: 8, letterSpacing: 2.2, color: COLORS.primarySoft },
  brandName: { fontFamily: 'Nunito-ExtraBold', fontSize: 22, lineHeight: 23, letterSpacing: 0.5, color: COLORS.text },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface },
  notificationDot: { position: 'absolute', top: 8, right: 9, width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.warning },
  profileButton: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.text, alignItems: 'center', justifyContent: 'center' },
  profileInitial: { fontFamily: 'Inter-Bold', fontSize: 14, color: COLORS.background },
  welcomeRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 18 },
  welcomeLabel: { fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.textMuted, marginBottom: 3 },
  welcomeName: { fontFamily: 'Nunito-ExtraBold', fontSize: 28, lineHeight: 32, color: COLORS.text },
  signOutButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 3 },
  signOutText: { fontFamily: 'Inter-Medium', fontSize: 12, color: COLORS.textMuted },
  errorBanner: { marginBottom: 16, padding: 12, borderRadius: 12, backgroundColor: '#42252e', borderWidth: 1, borderColor: '#71404b' },
  errorText: { fontFamily: 'Inter-Medium', fontSize: 12, lineHeight: 18, color: '#ffc4c7' },
  balanceCard: { borderRadius: 22, padding: 20, marginBottom: 14, minHeight: 166, justifyContent: 'space-between', shadowColor: '#061020', shadowOpacity: 0.28, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 4 },
  balanceCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  balanceLabel: { fontFamily: 'Inter-Medium', fontSize: 13, color: '#c3d5f6', marginBottom: 10 },
  balanceValue: { fontFamily: 'Nunito-ExtraBold', fontSize: 36, lineHeight: 42, color: '#ffffff', letterSpacing: -0.5 },
  balanceIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)' },
  balanceFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  balanceCaption: { fontFamily: 'Inter-Regular', fontSize: 12, color: '#b6c9eb' },
  balanceLink: { flexDirection: 'row', alignItems: 'center', fontFamily: 'Inter-SemiBold', fontSize: 12, color: '#ffffff' },
  statRow: { flexDirection: 'row', gap: 12, marginBottom: 18 },
  statRowWide: { maxWidth: 600 },
  statCard: { flex: 1, minHeight: 102, padding: 14, borderRadius: 16, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  statIcon: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderRadius: 10, marginBottom: 10 },
  statLabel: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.textMuted, marginBottom: 4 },
  statValue: { fontFamily: 'Nunito-Bold', fontSize: 18, color: COLORS.text },
  sectionGrid: { gap: 14 },
  sectionGridWide: { flexDirection: 'row', alignItems: 'stretch' },
  sectionCard: { padding: 16, borderRadius: 18, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, marginBottom: 14 },
  sectionCardWide: { flex: 1, marginBottom: 14 },
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontFamily: 'Nunito-Bold', fontSize: 17, color: COLORS.text },
  sectionSubtitle: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.textSubtle, marginTop: 3 },
  sectionAction: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.primarySoft, paddingTop: 3 },
  accountRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#233550' },
  accountIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 11, marginRight: 11 },
  accountInfo: { flex: 1, marginRight: 8 },
  accountName: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.text },
  accountType: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.textSubtle, marginTop: 2 },
  accountBalance: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.text },
  transactionRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderTopWidth: 1, borderTopColor: '#233550' },
  transactionIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 10, marginRight: 11 },
  transactionInfo: { flex: 1, marginRight: 8 },
  transactionDescription: { fontFamily: 'Inter-Medium', fontSize: 13, color: COLORS.text },
  transactionDate: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.textSubtle, marginTop: 2 },
  transactionAmount: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  positive: { color: COLORS.success },
  negative: { color: COLORS.danger },
  familyRow: { flexDirection: 'row', alignItems: 'flex-start', flexWrap: 'wrap', gap: 18 },
  familyMember: { width: 70, alignItems: 'center' },
  familyAvatarWrap: { position: 'relative', marginBottom: 7 },
  familyAvatar: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 25, backgroundColor: COLORS.primary },
  familyAvatarImage: { width: 50, height: 50, borderRadius: 25 },
  familyAvatarText: { fontFamily: 'Nunito-Bold', fontSize: 19, color: '#ffffff' },
  familyName: { maxWidth: 70, fontFamily: 'Inter-Medium', fontSize: 11, color: COLORS.text, textAlign: 'center' },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 4 },
  starsText: { fontFamily: 'Inter-SemiBold', fontSize: 11, color: COLORS.warning },
  pendingBadge: { position: 'absolute', right: -4, top: -4, minWidth: 18, height: 18, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: COLORS.danger, borderWidth: 2, borderColor: COLORS.surface },
  pendingBadgeText: { fontFamily: 'Inter-Bold', fontSize: 9, color: '#ffffff' },
  emptyBlock: { minHeight: 64, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.textSubtle, textAlign: 'center' },
  emptyFamily: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
});
