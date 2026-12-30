import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ChevronDown, X } from 'lucide-react-native';
import { COLORS } from '@/lib/theme';
import { AccountOption, DEFAULT_FILTERS, TransactionFilters, accountLabel, categoryLabel } from './transactionTypes';

interface TransactionFilterModalProps {
  visible: boolean;
  filters: TransactionFilters;
  accounts: AccountOption[];
  categories: AccountOption[];
  onClose: () => void;
  onApply: (filters: TransactionFilters) => void;
  onReset: () => void;
}

function SelectField({ label, value, options, onChange }: { label: string; value: string; options: { label: string; value: string }[]; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value)?.label ?? 'All';
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.label}>{label}</Text>
      <Pressable style={styles.select} onPress={() => setOpen((current) => !current)} accessibilityRole="button" accessibilityLabel={label}>
        <Text style={[styles.selectText, value === 'all' && styles.placeholder]} numberOfLines={1}>{selected}</Text>
        <ChevronDown size={18} color={COLORS.blueDark} />
      </Pressable>
      {open && (
        <View style={styles.optionList}>
          {options.map((option) => (
            <Pressable key={option.value} style={[styles.option, option.value === value && styles.optionSelected]} onPress={() => { onChange(option.value); setOpen(false); }}>
              <Text style={[styles.optionText, option.value === value && styles.optionTextSelected]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function RangeField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.label}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={COLORS.lightMuted} style={styles.input} keyboardType="decimal-pad" />
    </View>
  );
}

export function TransactionFilterModal({ visible, filters, accounts, categories, onClose, onApply, onReset }: TransactionFilterModalProps) {
  const [localFilters, setLocalFilters] = useState<TransactionFilters>(filters);

  useEffect(() => {
    if (visible) setLocalFilters(filters);
  }, [filters, visible]);

  function update<K extends keyof TransactionFilters>(key: K, value: TransactionFilters[K]): void {
    setLocalFilters((current) => ({ ...current, [key]: value }));
  }

  const sourceOptions = [{ label: 'All Accounts', value: 'all' }, ...accounts.map((account) => ({ label: accountLabel(account), value: account.id }))];
  const categoryOptions = [{ label: 'All Categories', value: 'all' }, ...categories.map((account) => ({ label: categoryLabel(account), value: account.id }))];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>Filter Transactions</Text>
            <Text style={styles.subtitle}>Narrow the activity shown in your list.</Text>
          </View>
          <Pressable style={styles.closeButton} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close filters">
            <X size={21} color={COLORS.blueDark} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <SelectField label="Date Range" value={localFilters.datePreset} options={[{ label: 'All Time', value: 'all' }, { label: 'This Month', value: 'thisMonth' }, { label: 'Last 30 Days', value: 'last30' }, { label: 'Last 90 Days', value: 'last90' }]} onChange={(value) => update('datePreset', value as TransactionFilters['datePreset'])} />
          <RangeField label="From" value={localFilters.dateFrom} onChange={(value) => update('dateFrom', value)} placeholder="mm/dd/yyyy" />
          <RangeField label="To" value={localFilters.dateTo} onChange={(value) => update('dateTo', value)} placeholder="mm/dd/yyyy" />
          <SelectField label="Account" value={localFilters.accountId} options={sourceOptions} onChange={(value) => update('accountId', value)} />
          <SelectField label="Type" value={localFilters.type} options={[{ label: 'All Types', value: 'all' }, { label: 'Income', value: 'income' }, { label: 'Expense', value: 'expense' }, { label: 'Transfer', value: 'transfer' }]} onChange={(value) => update('type', value as TransactionFilters['type'])} />
          <SelectField label="Detail" value={localFilters.categoryId} options={categoryOptions} onChange={(value) => update('categoryId', value)} />
          <View style={styles.rangeRow}>
            <View style={styles.rangeHalf}><RangeField label="Amount Min" value={localFilters.amountMin} onChange={(value) => update('amountMin', value)} placeholder="$0.00" /></View>
            <View style={styles.rangeHalf}><RangeField label="Amount Max" value={localFilters.amountMax} onChange={(value) => update('amountMax', value)} placeholder="$0.00" /></View>
          </View>
          <SelectField label="Payment Method" value={localFilters.paymentMethod} options={[{ label: 'All Methods', value: 'all' }, { label: 'Debit Card', value: 'Debit Card' }, { label: 'Credit Card', value: 'Credit Card' }, { label: 'Cash', value: 'Cash' }, { label: 'ACH', value: 'ACH' }, { label: 'Check', value: 'Check' }]} onChange={(value) => update('paymentMethod', value)} />
          <View style={styles.actionRow}>
            <Pressable style={styles.resetButton} onPress={() => { setLocalFilters(DEFAULT_FILTERS); onReset(); }}><Text style={styles.resetText}>Reset</Text></Pressable>
            <Pressable style={styles.applyButton} onPress={() => onApply(localFilters)}><Text style={styles.applyText}>Apply Filters</Text></Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.childBackground },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 22, paddingBottom: 8 },
  headerCopy: { flex: 1, paddingRight: 16 },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 30, lineHeight: 36, color: '#000000' },
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 23, color: COLORS.muted, marginTop: 6 },
  closeButton: { width: 40, height: 40, borderRadius: 12, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 42 },
  fieldGroup: { marginBottom: 18 },
  label: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 22, color: COLORS.text, marginBottom: 8 },
  select: { minHeight: 54, borderRadius: 14, borderWidth: 1, borderColor: '#d5d9de', paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 16, color: COLORS.text },
  placeholder: { color: COLORS.lightMuted },
  input: { minHeight: 54, borderRadius: 14, borderWidth: 1, borderColor: '#d5d9de', paddingHorizontal: 16, fontFamily: 'Inter-Regular', fontSize: 16, color: COLORS.text },
  optionList: { marginTop: 6, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white, overflow: 'hidden' },
  option: { paddingHorizontal: 16, paddingVertical: 13 },
  optionSelected: { backgroundColor: COLORS.blueSoft },
  optionText: { fontFamily: 'Inter-Regular', fontSize: 15, color: COLORS.text },
  optionTextSelected: { fontFamily: 'Inter-SemiBold', color: COLORS.blueDark },
  rangeRow: { flexDirection: 'row', gap: 12 },
  rangeHalf: { flex: 1 },
  actionRow: { flexDirection: 'row', gap: 12, marginTop: 12 },
  resetButton: { flex: 1, minHeight: 56, borderRadius: 16, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' },
  resetText: { fontFamily: 'Inter-SemiBold', fontSize: 16, color: COLORS.blueDark },
  applyButton: { flex: 1.5, minHeight: 56, borderRadius: 16, backgroundColor: COLORS.blue, alignItems: 'center', justifyContent: 'center' },
  applyText: { fontFamily: 'Inter-SemiBold', fontSize: 16, color: COLORS.white },
});
