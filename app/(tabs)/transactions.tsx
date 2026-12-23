import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TrendingUp, TrendingDown, ArrowLeftRight } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useProfile } from '@/context/ProfileContext';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { HouseholdHeader } from '@/components/shell/HouseholdHeader';
import { COLORS } from '@/lib/theme';

interface Transaction {
  id: string;
  description: string;
  amount: number;
  type: string;
  date: string;
  status: string;
  payment_method: string | null;
  notes: string | null;
}

const FILTERS = ['All', 'Income', 'Expense'];

export default function TransactionsScreen() {
  const { user } = useAuth();
  const { activeProfile } = useProfile();
  const { refreshVersion } = useAppNavigation();
  const displayName = activeProfile?.display_name ?? 'Your Profile';
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('All');

  useEffect(() => { load(); }, [user, refreshVersion]);

  async function load() {
    if (!user) return;
    const { data } = await supabase
      .from('transactions')
      .select('id, description, amount, type, date, status, payment_method, notes')
      .eq('user_id', user.id)
      .order('date', { ascending: false })
      .limit(50);
    setTransactions(data ?? []);
    setLoading(false);
    setRefreshing(false);
  }

  const filtered = transactions.filter(tx => {
    if (filter === 'Income') return tx.type === 'income';
    if (filter === 'Expense') return tx.type !== 'income';
    return true;
  });

  const totalIncome = transactions.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalExpenses = transactions.filter(t => t.type !== 'income').reduce((s, t) => s + t.amount, 0);

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <HouseholdHeader displayName={displayName} />
        <View style={styles.loadingCenter}>
          <ActivityIndicator color={COLORS.blue} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <HouseholdHeader displayName={displayName} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.blue} />}
      >
        <Text style={styles.pageTitle}>Transactions</Text>

        {/* Summary */}
        <View style={styles.summaryRow}>
          <View style={[styles.summaryCard, { backgroundColor: COLORS.successSoft }]}>
            <TrendingUp size={18} color={COLORS.green} />
            <Text style={styles.summaryLabel}>Income</Text>
            <Text style={[styles.summaryValue, { color: '#4ade80' }]}>
              +${totalIncome.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
          </View>
          <View style={[styles.summaryCard, { backgroundColor: COLORS.errorSoft }]}>
            <TrendingDown size={18} color={COLORS.red} />
            <Text style={styles.summaryLabel}>Expenses</Text>
            <Text style={[styles.summaryValue, { color: '#f87171' }]}>
              -${totalExpenses.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
          </View>
        </View>

        {/* Filters */}
        <View style={styles.filterRow}>
          {FILTERS.map(f => (
            <TouchableOpacity
              key={f}
              style={[styles.filterBtn, filter === f && styles.filterBtnActive]}
              onPress={() => setFilter(f)}
            >
              <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>{f}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Transaction List */}
        <View style={styles.list}>
          {filtered.length === 0 && (
            <View style={styles.emptyState}>
              <ArrowLeftRight size={40} color="#334155" />
              <Text style={styles.emptyText}>No transactions found</Text>
            </View>
          )}
          {filtered.map((tx, idx) => (
            <View key={tx.id} style={[styles.txRow, idx > 0 && styles.txBorder]}>
              <View style={[styles.txIcon, { backgroundColor: tx.type === 'income' ? '#052e16' : '#1e293b' }]}>
                {tx.type === 'income'
                  ? <TrendingUp size={16} color={COLORS.green} />
                  : <TrendingDown size={16} color={COLORS.red} />}
              </View>
              <View style={styles.txInfo}>
                <Text style={styles.txDesc} numberOfLines={1}>{tx.description}</Text>
                <View style={styles.txMeta}>
                  <Text style={styles.txDate}>
                    {new Date(tx.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </Text>
                  {tx.status && tx.status !== 'posted' && (
                    <View style={styles.statusBadge}>
                      <Text style={styles.statusText}>{tx.status}</Text>
                    </View>
                  )}
                </View>
              </View>
              <Text style={[styles.txAmount, tx.type === 'income' ? styles.positive : styles.negativeText]}>
                {tx.type === 'income' ? '+' : '-'}${Math.abs(tx.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  content: { padding: 20, paddingBottom: 40 },
  loadingCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  pageTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: 28, color: COLORS.text, marginBottom: 20 },
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  summaryCard: {
    flex: 1, borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: COLORS.border,
  },
  summaryLabel: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.muted, marginTop: 6, marginBottom: 2 },
  summaryValue: { fontFamily: 'Inter-Bold', fontSize: 16 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  filterBtn: {
    paddingVertical: 6, paddingHorizontal: 16,
    borderRadius: 20, backgroundColor: COLORS.white,
    borderWidth: 1, borderColor: COLORS.border,
  },
  filterBtnActive: { backgroundColor: COLORS.blue, borderColor: COLORS.blue },
  filterText: { fontFamily: 'Inter-Medium', fontSize: 13, color: COLORS.muted },
  filterTextActive: { color: '#fff' },
  list: { backgroundColor: COLORS.white, borderRadius: 16, borderWidth: 1, borderColor: '#334155', overflow: 'hidden' },
  txRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  txBorder: { borderTopWidth: 1, borderTopColor: COLORS.border },
  txIcon: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  txInfo: { flex: 1 },
  txDesc: { fontFamily: 'Inter-Medium', fontSize: 14, color: COLORS.text },
  txMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  txDate: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.lightMuted },
  statusBadge: { backgroundColor: COLORS.blueSoft, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 },
  statusText: { fontFamily: 'Inter-Medium', fontSize: 10, color: COLORS.accent, textTransform: 'capitalize' },
  txAmount: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  positive: { color: COLORS.green },
  negativeText: { color: COLORS.red },
  emptyState: { alignItems: 'center', padding: 40 },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.muted, marginTop: 12 },
});
