import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Calendar, ChevronDown, X } from 'lucide-react-native';
import { COLORS } from '@/lib/theme';
import {
  AccountOption,
  TransactionFormValues,
  TransactionRecord,
  accountLabel,
  categoryLabel,
} from './transactionTypes';

interface TransactionFormModalProps {
  visible: boolean;
  mode: 'add' | 'edit';
  transaction: TransactionRecord | null;
  accounts: AccountOption[];
  categories: AccountOption[];
  onClose: () => void;
  onSave: (values: TransactionFormValues) => Promise<void>;
}

interface SelectOption {
  label: string;
  value: string;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function initialValues(transaction: TransactionRecord | null, mode: 'add' | 'edit'): TransactionFormValues {
  if (transaction && mode === 'edit') {
    return {
      date: transaction.date,
      description: transaction.description,
      originalDescription: transaction.original_description ?? '',
      amount: String(Math.abs(transaction.amount)),
      type: transaction.type === 'income' ? 'income' : transaction.type === 'transfer' ? 'transfer' : 'expense',
      status: transaction.status === 'pending' ? 'pending' : transaction.status === 'excluded' ? 'excluded' : 'posted',
      bankAccountId: transaction.bank_account_id ?? 'all',
      categoryAccountId: transaction.category_account_id ?? 'all',
      paymentMethod: transaction.payment_method ?? '',
      notes: transaction.notes ?? '',
      postedDate: transaction.posted_at?.slice(0, 10) ?? '',
    };
  }
  return {
    date: today(),
    description: '',
    originalDescription: '',
    amount: '',
    type: 'expense',
    status: 'pending',
    bankAccountId: 'all',
    categoryAccountId: 'all',
    paymentMethod: '',
    notes: '',
    postedDate: '',
  };
}

function FieldLabel({ children, required = false }: { children: string; required?: boolean }) {
  return (
    <Text style={styles.fieldLabel}>
      {children}{required ? '*' : ''}
    </Text>
  );
}

function SelectField({ label, value, options, onChange }: { label: string; value: string; options: SelectOption[]; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value)?.label ?? options[0]?.label ?? 'Select';
  return (
    <View style={styles.fieldGroup}>
      <FieldLabel>{label}</FieldLabel>
      <Pressable style={styles.select} onPress={() => setOpen((current) => !current)} accessibilityRole="button" accessibilityLabel={label}>
        <Text style={[styles.selectText, value === 'all' && styles.placeholder]} numberOfLines={1}>{selected}</Text>
        <ChevronDown size={18} color={COLORS.blueDark} />
      </Pressable>
      {open && (
        <View style={styles.optionList}>
          {options.map((option) => (
            <Pressable
              key={option.value}
              style={[styles.option, option.value === value && styles.optionSelected]}
              onPress={() => {
                onChange(option.value);
                setOpen(false);
              }}
            >
              <Text style={[styles.optionText, option.value === value && styles.optionTextSelected]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function DateField({ label, value, onChange, required = false }: { label: string; value: string; onChange: (value: string) => void; required?: boolean }) {
  return (
    <View style={styles.fieldGroup}>
      <FieldLabel required={required}>{label}</FieldLabel>
      <View style={styles.inputWithIcon}>
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder="mm/dd/yyyy"
          placeholderTextColor={COLORS.lightMuted}
          style={styles.input}
          autoCapitalize="none"
          accessibilityLabel={label}
        />
        <Calendar size={19} color={COLORS.lightMuted} />
      </View>
    </View>
  );
}

function TextField({ label, value, onChange, placeholder, multiline = false, required = false, editable = true }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; multiline?: boolean; required?: boolean; editable?: boolean }) {
  return (
    <View style={styles.fieldGroup}>
      <FieldLabel required={required}>{label}</FieldLabel>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={COLORS.lightMuted}
        style={[styles.inputBox, multiline && styles.multiline, !editable && styles.readOnly]}
        multiline={multiline}
        editable={editable}
        textAlignVertical={multiline ? 'top' : 'center'}
        accessibilityLabel={label}
      />
    </View>
  );
}

export function TransactionFormModal({ visible, mode, transaction, accounts, categories, onClose, onSave }: TransactionFormModalProps) {
  const [values, setValues] = useState<TransactionFormValues>(initialValues(transaction, mode));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) setValues(initialValues(transaction, mode));
  }, [mode, transaction, visible]);

  const sourceAccounts = useMemo(
    () => accounts.filter((account) => account.class === 'asset' || account.class === 'liability'),
    [accounts],
  );
  const categoryOptions = useMemo(() => categories.filter((account) => account.class === 'expense' || account.class === 'income' || account.class === 'equity'), [categories]);
  const sourceOptions: SelectOption[] = [
    { label: 'Select account', value: 'all' },
    ...sourceAccounts.map((account) => ({ label: accountLabel(account), value: account.id })),
  ];
  const categorySelectOptions: SelectOption[] = [
    { label: 'Select category', value: 'all' },
    ...categoryOptions.map((account) => ({ label: categoryLabel(account), value: account.id })),
  ];

  function update<K extends keyof TransactionFormValues>(key: K, value: TransactionFormValues[K]): void {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function save(): Promise<void> {
    setSaving(true);
    try {
      await onSave(values);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.header}>
            <Pressable style={styles.closeButton} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close form">
              <X size={21} color={COLORS.blueDark} />
            </Pressable>
            <View style={styles.headerCopy}>
              <Text style={styles.title}>{mode === 'add' ? 'Add Transaction' : 'Edit Transaction'}</Text>
              {mode === 'edit' && <Text style={styles.subtitle}>Update transaction details.</Text>}
            </View>
            <View style={styles.headerSpacer} />
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <DateField label="Date" value={values.date} onChange={(value) => update('date', value)} required />
            <TextField label="Description" value={values.description} onChange={(value) => update('description', value)} placeholder="United Airlines" required />
            {mode === 'edit' && (
              <>
                <TextField label="Original Description" value={values.originalDescription} onChange={(value) => update('originalDescription', value)} placeholder="United Airlines" editable={false} />
              </>
            )}
            <SelectField label={mode === 'edit' ? 'Type' : 'Type'} value={values.type} onChange={(value) => update('type', value as TransactionFormValues['type'])} options={[{ label: 'Expense', value: 'expense' }, { label: 'Income', value: 'income' }, { label: 'Transfer', value: 'transfer' }]} />
            <TextField label="Amount" value={values.amount} onChange={(value) => update('amount', value.replace(/[^0-9.]/g, ''))} placeholder="$0.00" required />
            <SelectField label="Account (Source)" value={values.bankAccountId} onChange={(value) => update('bankAccountId', value)} options={sourceOptions} />
            <SelectField label="Category" value={values.categoryAccountId} onChange={(value) => update('categoryAccountId', value)} options={categorySelectOptions} />
            {mode === 'edit' && <SelectField label="Status" value={values.status} onChange={(value) => update('status', value as TransactionFormValues['status'])} options={[{ label: 'Pending', value: 'pending' }, { label: 'Posted', value: 'posted' }, { label: 'Excluded', value: 'excluded' }]} />}
            {mode === 'edit' && <DateField label="Posted Date" value={values.postedDate} onChange={(value) => update('postedDate', value)} />}
            <TextField label="Payment Method" value={values.paymentMethod} onChange={(value) => update('paymentMethod', value)} placeholder="Debit Card" />
            <TextField label={mode === 'edit' ? 'Notes' : 'Memo'} value={values.notes} onChange={(value) => update('notes', value)} placeholder="Optional notes" multiline />
            <Pressable style={[styles.saveButton, saving && styles.disabledButton]} onPress={() => void save()} disabled={saving}>
              <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save'}</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.childBackground },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 24, paddingTop: 18, paddingBottom: 10 },
  closeButton: { width: 40, height: 40, borderRadius: 12, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1, paddingHorizontal: 16 },
  headerSpacer: { width: 40 },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 30, lineHeight: 35, color: '#000000' },
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 24, color: COLORS.muted, marginTop: 6 },
  content: { paddingHorizontal: 24, paddingTop: 18, paddingBottom: 40 },
  fieldGroup: { marginBottom: 18 },
  fieldLabel: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 22, color: COLORS.text, marginBottom: 8 },
  inputBox: { minHeight: 54, borderRadius: 14, borderWidth: 1, borderColor: '#d5d9de', backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 16, fontFamily: 'Inter-Regular', fontSize: 16, color: COLORS.text },
  input: { flex: 1, minHeight: 52, paddingHorizontal: 16, fontFamily: 'Inter-Regular', fontSize: 16, color: COLORS.text },
  inputWithIcon: { minHeight: 54, borderRadius: 14, borderWidth: 1, borderColor: '#d5d9de', flexDirection: 'row', alignItems: 'center', paddingRight: 16 },
  multiline: { minHeight: 112, paddingTop: 14 },
  readOnly: { color: COLORS.lightMuted },
  select: { minHeight: 54, borderRadius: 14, borderWidth: 1, borderColor: '#d5d9de', paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 16, color: COLORS.text },
  placeholder: { color: COLORS.lightMuted },
  optionList: { marginTop: 6, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white, overflow: 'hidden' },
  option: { paddingHorizontal: 16, paddingVertical: 13 },
  optionSelected: { backgroundColor: COLORS.blueSoft },
  optionText: { fontFamily: 'Inter-Regular', fontSize: 15, color: COLORS.text },
  optionTextSelected: { fontFamily: 'Inter-SemiBold', color: COLORS.blueDark },
  saveButton: { marginTop: 10, minHeight: 56, borderRadius: 16, backgroundColor: COLORS.blue, alignItems: 'center', justifyContent: 'center' },
  disabledButton: { opacity: 0.55 },
  saveText: { fontFamily: 'Inter-SemiBold', fontSize: 17, color: COLORS.white },
});
