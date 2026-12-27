import { useEffect, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  AlertCircle,
  ArrowLeftRight,
  Car,
  CreditCard,
  HeartPulse,
  HelpCircle,
  Home,
  Landmark,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useProfile } from '@/context/ProfileContext';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { COLORS } from '@/lib/theme';

interface Account {
  id: string;
  display_name: string | null;
  account_type: string | null;
  account_detail: string | null;
  class: string | null;
  current_balance: number | null;
  available_balance: number | null;
  credit_limit: number | null;
  institution_name: string | null;
  color: string | null;
  parent_account_id: string | null;
}

interface AccountGroup {
  key: string;
  label: string;
  isBank: boolean;
  accounts: (Account & { isSubAccount?: boolean })[];
  total: number;
}

function detailOf(account: Account): string {
  return (account.account_detail ?? account.account_type ?? '').toLowerCase().replace(/\s+/g, '_');
}

function isBankAccount(account: Account): boolean {
  const detail = detailOf(account);
  return (
    (account.class === 'asset' && ['checking_account', 'savings_account', 'checking', 'savings', 'cash'].includes(detail)) ||
    (account.class === 'liability' && ['credit_card', 'credit card', 'credit_card_account'].includes(detail))
  );
}

function isLoanAccount(account: Account): boolean {
  const detail = detailOf(account);
  return account.class === 'liability' || ['loan', 'mortgage', 'line_of_credit'].includes(detail);
}

function accountIcon(account: Account, color: string) {
  const size = 20;
  const detail = detailOf(account);
  if (account.class === 'liability' && (detail.includes('credit') || detail === 'credit_card')) return <CreditCard size={size} color={color} />;
  if (detail.includes('mortgage') || detail.includes('rent')) return <Home size={size} color={color} />;
  if (detail.includes('loan') || detail.includes('vehicle') || detail.includes('auto')) return <Car size={size} color={color} />;
  if (detail.includes('medical') || detail.includes('health')) return <HeartPulse size={size} color={color} />;
  if (account.class === 'asset' && (detail.includes('investment') || detail.includes('brokerage'))) return <TrendingUp size={size} color={color} />;
  if (isBankAccount(account)) return <Landmark size={size} color={color} />;
  if (account.class === 'liability') return <ArrowLeftRight size={size} color={color} />;
  if (account.class === 'asset') return <Wallet size={size} color={color} />;
  return <HelpCircle size={size} color={color} />;
}

function currency(value: number): string {
  return `$${Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function groupAccounts(accounts: Account[]): AccountGroup[] {
  const bankGroups = new Map<string, (Account & { isSubAccount?: boolean })[]>();
  const assets: (Account & { isSubAccount?: boolean })[] = [];
  const liabilities: (Account & { isSubAccount?: boolean })[] = [];
  const other: (Account & { isSubAccount?: boolean })[] = [];

  const topLevel = accounts.filter((account) => !account.parent_account_id);
  for (const account of topLevel) {
    if (isBankAccount(account)) {
      const key = account.institution_name?.trim() || 'Other Banks';
      if (!bankGroups.has(key)) bankGroups.set(key, []);
      bankGroups.get(key)!.push(account);
    } else if (isLoanAccount(account)) {
      liabilities.push(account);
    } else if (account.class === 'asset') {
      assets.push(account);
    } else {
      other.push(account);
    }
  }
  for (const account of accounts.filter((a) => a.parent_account_id)) {
    const parent = topLevel.find((candidate) => candidate.id === account.parent_account_id);
    if (parent && isBankAccount(parent)) {
      const key = parent.institution_name?.trim() || 'Other Banks';
      bankGroups.get(key)?.push({ ...account, isSubAccount: true });
    } else {
      other.push({ ...account, isSubAccount: true });
    }
  }

  const byName = (a: Account, b: Account) => (a.display_name ?? '').localeCompare(b.display_name ?? '');
  const groups: AccountGroup[] = [];
  for (const [key, rows] of [...bankGroups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const sorted = [...rows].sort(byName);
    groups.push({
      key: `bank:${key}`,
      label: key,
      isBank: true,
      accounts: sorted,
      total: sorted.reduce((sum, account) => sum + (account.current_balance ?? 0), 0),
    });
  }
  if (assets.length > 0) {
    const sorted = [...assets].sort(byName);
    groups.push({ key: '__assets', label: 'Assets', isBank: false, accounts: sorted, total: sorted.reduce((sum, a) => sum + (a.current_balance ?? 0), 0) });
  }
  if (liabilities.length > 0) {
    const sorted = [...liabilities].sort(byName);
    groups.push({ key: '__liabilities', label: 'Liabilities', isBank: false, accounts: sorted, total: sorted.reduce((sum, a) => sum + (a.current_balance ?? 0), 0) });
  }
  if (other.length > 0) {
    const sorted = [...other].sort(byName);
    groups.push({ key: '__other', label: 'Other', isBank: false, accounts: sorted, total: sorted.reduce((sum, a) => sum + (a.current_balance ?? 0), 0) });
  }
  return groups;
}

export function AccountsPanel() {
  const { activeProfile } = useProfile();
  const { refreshVersion, reportScroll } = useAppNavigation();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfile?.id, refreshVersion]);

  async function load(): Promise<void> {
    if (!activeProfile?.id) {
      setLoading(false);
      return;
    }
    const { data, error: loadError } = await supabase
      .from('user_chart_of_accounts')
      .select(
        'id, display_name, account_type, account_detail, class, current_balance, available_balance, credit_limit, institution_name, color, parent_account_id'
      )
      .eq('profile_id', activeProfile.id)
      .eq('is_active', true)
      .order('display_name');
    if (loadError) {
      setError('We could not load your accounts. Pull down to refresh.');
    } else {
      setError(null);
      setAccounts((data ?? []) as Account[]);
    }
    setLoading(false);
    setRefreshing(false);
  }

  const groups = useMemo(() => groupAccounts(accounts), [accounts]);
  const totalAssets = accounts.reduce((sum, account) => (account.class === 'asset' ? sum + (account.current_balance ?? 0) : sum), 0);
  const totalDebts = accounts.reduce((sum, account) => (account.class === 'liability' ? sum + Math.abs(account.current_balance ?? 0) : sum), 0);

  if (loading) return <View style={styles.loading} />;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      onScroll={(event) => reportScroll(event.nativeEvent.contentOffset.y)}
      scrollEventThrottle={16}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            void load();
          }}
          tintColor={COLORS.blue}
        />
      }
    >
      <View style={styles.titleRow}>
        <View>
          <Text style={styles.eyebrow}>BANKING</Text>
          <Text style={styles.title}>Accounts</Text>
        </View>
        <View style={styles.refreshButton}>
          <RefreshCw size={18} color={COLORS.blueDark} />
        </View>
      </View>

      {error && (
        <View style={styles.errorCard}>
          <AlertCircle size={18} color={COLORS.red} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {accounts.length > 0 && (
        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Assets</Text>
            <Text style={styles.summaryValue}>{currency(totalAssets)}</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Debts</Text>
            <Text style={[styles.summaryValue, styles.negative]}>{currency(totalDebts)}</Text>
          </View>
        </View>
      )}

      {groups.map((group) => (
        <View key={group.key} style={styles.group}>
          <View style={styles.groupHeader}>
            <Text style={styles.groupName} numberOfLines={1}>{group.label}</Text>
            <Text style={[styles.groupTotal, group.total < 0 && styles.negative]}>
              {group.total < 0 ? '-' : ''}{currency(group.total)}
            </Text>
          </View>
          <View style={styles.groupCard}>
            {group.accounts.map((account, index) => (
              <View key={account.id} style={[styles.accountRow, index > 0 && styles.accountBorder]}>
                <View style={[styles.iconWrap, { backgroundColor: (account.color ?? COLORS.blue) + '20' }]}>
                  {accountIcon(account, account.color ?? COLORS.blue)}
                </View>
                <View style={styles.accountInfo}>
                  <Text style={styles.accountName} numberOfLines={1}>
                    {account.display_name ?? 'Unnamed account'}
                  </Text>
                  <Text style={styles.accountMeta} numberOfLines={1}>
                    {account.institution_name
                      ?? (account.account_detail ?? account.account_type ?? '')
                        .replace(/_/g, ' ')
                        .replace(/\b\w/g, (letter) => letter.toUpperCase())}
                  </Text>
                  {account.credit_limit != null && (
                    <Text style={styles.accountMeta}>Limit: {currency(account.credit_limit)}</Text>
                  )}
                </View>
                <View style={styles.accountRight}>
                  <Text style={[styles.accountBalance, (account.current_balance ?? 0) < 0 && styles.negative]}>
                    {currency(account.current_balance ?? 0)}
                  </Text>
                  {account.available_balance != null && (
                    <Text style={styles.availLabel}>Avail: {currency(account.available_balance)}</Text>
                  )}
                </View>
              </View>
            ))}
          </View>
        </View>
      ))}

      {accounts.length === 0 && (
        <View style={styles.emptyState}>
          <Landmark size={44} color={COLORS.blueDark} strokeWidth={1.5} />
          <Text style={styles.emptyTitle}>No Accounts Yet</Text>
          <Text style={styles.emptyText}>Accounts you add in the Savvy web app will show up here automatically.</Text>
        </View>
      )}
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
  refreshButton: {
    width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border,
  },
  errorCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.errorSoft,
    borderWidth: 1, borderColor: '#f3c6c8', borderRadius: 14, padding: 12,
  },
  errorText: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, color: COLORS.red },
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryCard: {
    flex: 1, backgroundColor: COLORS.white, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, padding: 14,
  },
  summaryLabel: { fontFamily: 'Inter-SemiBold', fontSize: 11, color: COLORS.muted, textTransform: 'uppercase', letterSpacing: 0.8 },
  summaryValue: { fontFamily: 'Nunito-Bold', fontSize: 18, color: COLORS.text, marginTop: 4 },
  group: { marginBottom: 4 },
  groupHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 8, paddingHorizontal: 4,
  },
  groupName: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.muted, textTransform: 'uppercase', letterSpacing: 0.8, flex: 1, marginRight: 8 },
  groupTotal: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.text },
  groupCard: {
    backgroundColor: COLORS.white, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden',
  },
  accountRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  accountBorder: { borderTopWidth: 1, borderTopColor: COLORS.border },
  iconWrap: {
    width: 42, height: 42, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  accountInfo: { flex: 1 },
  accountName: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.text },
  accountMeta: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.muted, marginTop: 2 },
  accountRight: { alignItems: 'flex-end' },
  accountBalance: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: COLORS.text },
  availLabel: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted, marginTop: 2 },
  negative: { color: COLORS.red },
  emptyState: { alignItems: 'center', padding: 60 },
  emptyTitle: { fontFamily: 'Nunito-Bold', fontSize: 20, color: COLORS.text, marginTop: 16, marginBottom: 8 },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 22, color: COLORS.muted, textAlign: 'center' },
});
