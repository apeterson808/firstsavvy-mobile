import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Filter, MoreHorizontal, Plus, Search, SlidersHorizontal, TrendingDown, TrendingUp } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useProfile } from '@/context/ProfileContext';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { COLORS } from '@/lib/theme';
import { TransactionDetailCard } from './TransactionDetailCard';
import { TransactionFilterModal } from './TransactionFilterModal';
import { TransactionFormModal } from './TransactionFormModal';
import { AccountOption, DEFAULT_FILTERS, TransactionFilters, TransactionFormValues, TransactionRecord, formatCurrency, formatTransactionDate, transactionStatus } from './transactionTypes';

const STATUS_FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Pending', value: 'pending' },
  { label: 'Posted', value: 'posted' },
  { label: 'Excluded', value: 'excluded' },
] as const;

function accountOptions(data: unknown): AccountOption[] {
  return (Array.isArray(data) ? data : []) as AccountOption[];
}

function parseAmount(value: string): number | null {
  const amount = Number(value.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function isWithinDateRange(dateValue: string, filters: TransactionFilters): boolean {
  const date = new Date(`${dateValue}T00:00:00`).getTime();
  if (Number.isNaN(date)) return false;
  const now = new Date();
  if (filters.datePreset !== 'all') {
    const start = new Date(now);
    if (filters.datePreset === 'thisMonth') start.setDate(1);
    if (filters.datePreset === 'last30') start.setDate(now.getDate() - 30);
    if (filters.datePreset === 'last90') start.setDate(now.getDate() - 90);
    if (date < start.setHours(0, 0, 0, 0)) return false;
  }
  if (filters.dateFrom) {
    const from = new Date(`${filters.dateFrom}T00:00:00`).getTime();
    if (!Number.isNaN(from) && date < from) return false;
  }
  if (filters.dateTo) {
    const to = new Date(`${filters.dateTo}T23:59:59`).getTime();
    if (!Number.isNaN(to) && date > to) return false;
  }
  return true;
}

function dateForInsert(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().slice(0, 10);
  return value.includes('-') ? value : parsed.toISOString().slice(0, 10);
}

function timestampForDate(value: string): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function TransactionsPanel() {
  const { user } = useAuth();
  const { activeProfile } = useProfile();
  const { refreshVersion, reportScroll } = useAppNavigation();
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]['value']>('all');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<TransactionFilters>(DEFAULT_FILTERS);
  const [filterOpen, setFilterOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'add' | 'edit'>('add');
  const [editingTransaction, setEditingTransaction] = useState<TransactionRecord | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfile?.id, refreshVersion]);

  async function load(): Promise<void> {
    if (!activeProfile?.id) {
      setTransactions([]);
      setAccounts([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setLoading(true);
    const [transactionResult, accountResult] = await Promise.all([
      supabase
        .from('transactions')
        .select('id, date, description, amount, notes, status, type, payment_method, category_account_id, bank_account_id, original_description, posted_at, created_at, is_split, source')
        .eq('profile_id', activeProfile.id)
        .order('date', { ascending: false })
        .limit(100),
      supabase
        .from('user_chart_of_accounts')
        .select('id, display_name, institution_name, class, account_detail, current_balance')
        .eq('profile_id', activeProfile.id)
        .eq('is_active', true)
        .order('display_name'),
    ]);
    if (transactionResult.error || accountResult.error) {
      setError('We could not load your transactions. Pull down to refresh.');
    } else {
      setError(null);
      setTransactions((transactionResult.data ?? []) as TransactionRecord[]);
      setAccounts(accountOptions(accountResult.data));
    }
    setLoading(false);
    setRefreshing(false);
  }

  const categories = useMemo(() => accounts.filter((account) => account.class === 'expense' || account.class === 'income' || account.class === 'equity'), [accounts]);
  const sourceAccounts = useMemo(() => accounts.filter((account) => account.class === 'asset' || account.class === 'liability'), [accounts]);

  const filteredTransactions = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const minAmount = filters.amountMin ? Number(filters.amountMin) : null;
    const maxAmount = filters.amountMax ? Number(filters.amountMax) : null;
    return transactions.filter((transaction) => {
      const type = transaction.type === 'income' ? 'income' : transaction.type === 'transfer' ? 'transfer' : 'expense';
      const matchesStatus = statusFilter === 'all' || transactionStatus(transaction) === statusFilter;
      const matchesSearch = !normalizedSearch || `${transaction.description} ${transaction.original_description ?? ''}`.toLowerCase().includes(normalizedSearch);
      const matchesType = filters.type === 'all' || type === filters.type;
      const matchesAccount = filters.accountId === 'all' || transaction.bank_account_id === filters.accountId;
      const matchesCategory = filters.categoryId === 'all' || transaction.category_account_id === filters.categoryId;
      const matchesPayment = filters.paymentMethod === 'all' || transaction.payment_method === filters.paymentMethod;
      const matchesMin = minAmount === null || Math.abs(transaction.amount) >= minAmount;
      const matchesMax = maxAmount === null || Math.abs(transaction.amount) <= maxAmount;
      return matchesStatus && matchesSearch && matchesType && matchesAccount && matchesCategory && matchesPayment && matchesMin && matchesMax && isWithinDateRange(transaction.date, filters);
    });
  }, [filters, search, statusFilter, transactions]);

  const totalIncome = transactions.filter((transaction) => transaction.type === 'income').reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
  const totalExpenses = transactions.filter((transaction) => transaction.type !== 'income').reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);

  async function saveTransaction(values: TransactionFormValues): Promise<void> {
    if (!activeProfile?.id) return;
    const amount = parseAmount(values.amount);
    if (!amount || !values.description.trim()) {
      setActionMessage('Add a description and a valid amount before saving.');
      return;
    }
    const payload = {
      profile_id: activeProfile.id,
      user_id: user?.id ?? null,
      date: dateForInsert(values.date),
      description: values.description.trim(),
      original_description: values.originalDescription.trim() || values.description.trim(),
      amount,
      type: values.type,
      status: values.status,
      bank_account_id: values.bankAccountId === 'all' ? null : values.bankAccountId,
      category_account_id: values.categoryAccountId === 'all' ? null : values.categoryAccountId,
      payment_method: values.paymentMethod.trim() || null,
      notes: values.notes.trim() || null,
      posted_at: timestampForDate(values.postedDate) ?? (values.status === 'posted' ? new Date().toISOString() : null),
      include_in_reports: values.status !== 'excluded',
    };
    const result = formMode === 'add'
      ? await supabase.from('transactions').insert(payload)
      : await supabase.from('transactions').update(payload).eq('id', editingTransaction?.id ?? '').eq('profile_id', activeProfile.id);
    if (result.error) {
      setActionMessage('The transaction could not be saved. Please try again.');
      return;
    }
    setFormOpen(false);
    setEditingTransaction(null);
    setActionMessage(formMode === 'add' ? 'Transaction added.' : 'Transaction updated.');
    await load();
  }

  async function updateStatus(transaction: TransactionRecord, status: 'posted' | 'excluded'): Promise<void> {
    if (!activeProfile?.id) return;
    const { error: updateError } = await supabase
      .from('transactions')
      .update({ status, include_in_reports: status !== 'excluded', posted_at: status === 'posted' ? new Date().toISOString() : transaction.posted_at })
      .eq('id', transaction.id)
      .eq('profile_id', activeProfile.id);
    if (updateError) {
      setActionMessage('That transaction could not be updated. Please try again.');
      return;
    }
    setActionMessage(status === 'posted' ? 'Transaction posted.' : 'Transaction excluded.');
    await load();
  }

  async function saveDetails(transaction: TransactionRecord, paymentMethod: string, notes: string): Promise<void> {
    if (!activeProfile?.id) return;
    const { error: updateError } = await supabase
      .from('transactions')
      .update({ payment_method: paymentMethod.trim() || null, notes: notes.trim() || null })
      .eq('id', transaction.id)
      .eq('profile_id', activeProfile.id);
    if (updateError) {
      setActionMessage('The transaction details could not be saved. Please try again.');
      return;
    }
    setActionMessage('Transaction details saved.');
    await load();
  }

  function openEdit(transaction: TransactionRecord): void {
    setEditingTransaction(transaction);
    setFormMode('edit');
    setFormOpen(true);
  }

  function openAdd(): void {
    setEditingTransaction(null);
    setFormMode('add');
    setFormOpen(true);
  }

  function secondaryAction(action: 'split' | 'rule'): void {
    setActionMessage(action === 'split' ? 'The split editor will be added next without changing this transaction.' : 'The rule form will be added next without changing this transaction.');
  }

  if (loading) {
    return <View style={styles.loading}><ActivityIndicator color={COLORS.blue} /></View>;
  }

  return (
    <>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        onScroll={(event) => reportScroll(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={COLORS.blue} />}
      >
        <View style={styles.titleRow}>
          <View style={styles.titleCopy}>
            <Text style={styles.eyebrow}>BANKING</Text>
            <Text style={styles.title}>Transactions</Text>
            <Text style={styles.subtitle}>Review, organize, and manage your household activity.</Text>
          </View>
          <Pressable style={styles.addButton} onPress={openAdd} accessibilityRole="button" accessibilityLabel="Add transaction"><Plus size={20} color={COLORS.white} /></Pressable>
        </View>

        <View style={styles.summaryRow}>
          <View style={[styles.summaryCard, styles.incomeCard]}><TrendingUp size={17} color={COLORS.green} /><Text style={styles.summaryLabel}>Income</Text><Text style={styles.incomeValue}>+{formatCurrency(totalIncome)}</Text></View>
          <View style={[styles.summaryCard, styles.expenseCard]}><TrendingDown size={17} color={COLORS.red} /><Text style={styles.summaryLabel}>Expenses</Text><Text style={styles.expenseValue}>-{formatCurrency(totalExpenses)}</Text></View>
        </View>

        <View style={styles.toolbar}>
          <View style={styles.searchBox}><Search size={17} color={COLORS.lightMuted} /><TextInput value={search} onChangeText={setSearch} placeholder="Search transactions" placeholderTextColor={COLORS.lightMuted} style={styles.searchInput} /></View>
          <Pressable style={styles.filterButton} onPress={() => setFilterOpen(true)} accessibilityRole="button" accessibilityLabel="Filter transactions"><SlidersHorizontal size={18} color={COLORS.blueDark} /></Pressable>
          <Pressable style={styles.filterButton} onPress={() => setActionMessage('More transaction actions will be available here.')} accessibilityRole="button" accessibilityLabel="More transaction actions"><MoreHorizontal size={18} color={COLORS.blueDark} /></Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.statusRow}>
          {STATUS_FILTERS.map((item) => {
            const count = item.value === 'all' ? transactions.length : transactions.filter((transaction) => transactionStatus(transaction) === item.value).length;
            return <Pressable key={item.value} style={[styles.statusPill, statusFilter === item.value && styles.statusPillActive]} onPress={() => setStatusFilter(item.value)}><Text style={[styles.statusPillText, statusFilter === item.value && styles.statusPillTextActive]}>{item.label} <Text style={statusFilter === item.value ? styles.statusPillTextActive : styles.countText}>{count}</Text></Text></Pressable>;
          })}
        </ScrollView>

        {error && <View style={styles.errorCard}><Text style={styles.errorText}>{error}</Text></View>}
        {actionMessage && <Pressable style={styles.notice} onPress={() => setActionMessage(null)}><Text style={styles.noticeText}>{actionMessage}</Text><Text style={styles.noticeDismiss}>Dismiss</Text></Pressable>}

        <View style={styles.listCard}>
          <View style={styles.listHeader}><Text style={styles.listTitle}>Activity</Text><Text style={styles.listCount}>{filteredTransactions.length} shown</Text></View>
          {filteredTransactions.length === 0 && <View style={styles.emptyState}><ArrowLeftRight size={34} color={COLORS.blueDark} /><Text style={styles.emptyTitle}>No transactions found</Text><Text style={styles.emptyText}>Try changing your search or filters.</Text></View>}
          {filteredTransactions.map((transaction, index) => {
            const expanded = expandedId === transaction.id;
            const isIncome = transaction.type === 'income';
            const status = transactionStatus(transaction);
            const account = accounts.find((candidate) => candidate.id === transaction.bank_account_id);
            return (
              <View key={transaction.id} style={[styles.transactionBlock, index > 0 && styles.transactionBorder]}>
                <Pressable style={styles.transactionRow} onPress={() => setExpandedId(expanded ? null : transaction.id)} accessibilityRole="button" accessibilityLabel={`Open ${transaction.description}`}>
                  <View style={[styles.transactionIcon, { backgroundColor: isIncome ? COLORS.successSoft : COLORS.blueSoft }]}>{isIncome ? <ArrowDownLeft size={18} color={COLORS.green} /> : transaction.type === 'transfer' ? <ArrowLeftRight size={18} color={COLORS.blueDark} /> : <ArrowUpRight size={18} color={COLORS.red} />}</View>
                  <View style={styles.transactionInfo}><Text style={styles.transactionDescription} numberOfLines={1}>{transaction.description}</Text><View style={styles.transactionMeta}><Text style={styles.transactionDate}>{formatTransactionDate(transaction.date)}</Text><Text style={styles.dot}>·</Text><Text style={styles.transactionAccount} numberOfLines={1}>{account?.display_name ?? 'Unassigned account'}</Text></View></View>
                  <View style={styles.transactionAmountWrap}><Text style={[styles.transactionAmount, isIncome ? styles.incomeText : styles.expenseText]}>{isIncome ? '+' : '-'}{formatCurrency(Math.abs(transaction.amount))}</Text><Text style={[styles.statusText, status === 'pending' && styles.pendingText, status === 'excluded' && styles.excludedText]}>{status}</Text></View>
                </Pressable>
                {expanded && <TransactionDetailCard transaction={transaction} accounts={sourceAccounts} categories={categories} onClose={() => setExpandedId(null)} onEdit={() => openEdit(transaction)} onSave={(paymentMethod, notes) => saveDetails(transaction, paymentMethod, notes)} onPost={() => updateStatus(transaction, 'posted')} onExclude={() => updateStatus(transaction, 'excluded')} onSecondaryAction={secondaryAction} />}
              </View>
            );
          })}
        </View>
      </ScrollView>
      <TransactionFilterModal visible={filterOpen} filters={filters} accounts={sourceAccounts} categories={categories} onClose={() => setFilterOpen(false)} onApply={(nextFilters) => { setFilters(nextFilters); setFilterOpen(false); }} onReset={() => { setFilters(DEFAULT_FILTERS); setFilterOpen(false); }} />
      <TransactionFormModal visible={formOpen} mode={formMode} transaction={editingTransaction} accounts={sourceAccounts} categories={categories} onClose={() => { setFormOpen(false); setEditingTransaction(null); }} onSave={saveTransaction} />
    </>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 108, paddingBottom: 44 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.background },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 18 },
  titleCopy: { flex: 1, paddingRight: 14 },
  eyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 10, letterSpacing: 1.2, color: COLORS.lightMuted },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 29, lineHeight: 35, color: COLORS.text, marginTop: 3 },
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, color: COLORS.muted, marginTop: 5 },
  addButton: { width: 42, height: 42, borderRadius: 14, backgroundColor: COLORS.blue, alignItems: 'center', justifyContent: 'center' },
  summaryRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  summaryCard: { flex: 1, borderRadius: 16, padding: 14, borderWidth: 1 },
  incomeCard: { backgroundColor: COLORS.successSoft, borderColor: '#c5e9d9' },
  expenseCard: { backgroundColor: COLORS.errorSoft, borderColor: '#f3c6c8' },
  summaryLabel: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.muted, marginTop: 7 },
  incomeValue: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: COLORS.green, marginTop: 3 },
  expenseValue: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: COLORS.red, marginTop: 3 },
  toolbar: { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 12 },
  searchBox: { flex: 1, minHeight: 44, borderRadius: 13, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  searchInput: { flex: 1, minHeight: 42, marginLeft: 8, fontFamily: 'Inter-Regular', fontSize: 13, color: COLORS.text },
  filterButton: { width: 44, height: 44, borderRadius: 13, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  statusRow: { gap: 8, paddingBottom: 16 },
  statusPill: { paddingHorizontal: 14, minHeight: 34, borderRadius: 17, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  statusPillActive: { backgroundColor: COLORS.blue, borderColor: COLORS.blue },
  statusPillText: { fontFamily: 'Inter-Medium', fontSize: 12, color: COLORS.muted },
  statusPillTextActive: { color: COLORS.white },
  countText: { color: COLORS.lightMuted },
  listCard: { backgroundColor: COLORS.white, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  listTitle: { fontFamily: 'Inter-SemiBold', fontSize: 16, color: COLORS.text },
  listCount: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.lightMuted },
  transactionBlock: {},
  transactionBorder: { borderTopWidth: 1, borderTopColor: COLORS.border },
  transactionRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 14 },
  transactionIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 11 },
  transactionInfo: { flex: 1, minWidth: 0 },
  transactionDescription: { fontFamily: 'Inter-Medium', fontSize: 14, color: COLORS.text },
  transactionMeta: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 5 },
  transactionDate: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted },
  dot: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted },
  transactionAccount: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted },
  transactionAmountWrap: { alignItems: 'flex-end', marginLeft: 8 },
  transactionAmount: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  incomeText: { color: COLORS.green },
  expenseText: { color: COLORS.red },
  statusText: { fontFamily: 'Inter-Medium', fontSize: 10, color: COLORS.green, textTransform: 'capitalize', marginTop: 4 },
  pendingText: { color: COLORS.yellow },
  excludedText: { color: COLORS.lightMuted },
  errorCard: { marginHorizontal: 12, marginBottom: 12, borderRadius: 12, padding: 12, backgroundColor: COLORS.errorSoft },
  errorText: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, color: COLORS.red },
  notice: { marginBottom: 12, borderRadius: 12, padding: 12, backgroundColor: COLORS.blueSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  noticeText: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, color: COLORS.blueDark },
  noticeDismiss: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.blueDark, marginLeft: 10 },
  emptyState: { alignItems: 'center', paddingHorizontal: 30, paddingVertical: 48 },
  emptyTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: COLORS.text, marginTop: 10 },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 13, color: COLORS.muted, textAlign: 'center', marginTop: 5 },
});
