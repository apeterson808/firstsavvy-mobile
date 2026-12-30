import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChevronDown, FileText, Pencil, Upload, X } from 'lucide-react-native';
import { COLORS } from '@/lib/theme';
import { AccountOption, TransactionRecord, accountLabel, categoryLabel, formatCurrency, formatTransactionDate, transactionStatus } from './transactionTypes';

interface TransactionDetailCardProps {
  transaction: TransactionRecord;
  accounts: AccountOption[];
  categories: AccountOption[];
  onClose: () => void;
  onEdit: () => void;
  onSave: (paymentMethod: string, notes: string) => Promise<void>;
  onPost: () => Promise<void>;
  onExclude: () => Promise<void>;
  onSecondaryAction: (action: 'split' | 'rule') => void;
}

function SelectField({ value, options, onChange }: { value: string; options: string[]; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable style={styles.select} onPress={() => setOpen((current) => !current)} accessibilityRole="button" accessibilityLabel="Payment method">
        <Text style={[styles.selectText, !value && styles.placeholder]}>{value || 'Select payment method'}</Text>
        <ChevronDown size={18} color={COLORS.blueDark} />
      </Pressable>
      {open && (
        <View style={styles.optionList}>
          {options.map((option) => (
            <Pressable key={option} style={styles.option} onPress={() => { onChange(option); setOpen(false); }}><Text style={styles.optionText}>{option}</Text></Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export function TransactionDetailCard({ transaction, accounts, categories, onClose, onEdit, onSave, onPost, onExclude, onSecondaryAction }: TransactionDetailCardProps) {
  const [mode, setMode] = useState<'categorize' | 'match'>('categorize');
  const [paymentMethod, setPaymentMethod] = useState(transaction.payment_method ?? '');
  const [notes, setNotes] = useState(transaction.notes ?? '');
  const [saving, setSaving] = useState(false);
  const status = transactionStatus(transaction);
  const account = accounts.find((candidate) => candidate.id === transaction.bank_account_id);
  const category = categories.find((candidate) => candidate.id === transaction.category_account_id);

  useEffect(() => {
    setPaymentMethod(transaction.payment_method ?? '');
    setNotes(transaction.notes ?? '');
  }, [transaction]);

  async function saveDetails(): Promise<void> {
    setSaving(true);
    try {
      await onSave(paymentMethod, notes);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.detailHeader}>
        <View style={styles.detailHeading}>
          <Text style={styles.detailTitle}>Transaction details</Text>
          <Text style={styles.detailMeta}>{formatTransactionDate(transaction.date)} · {accountLabel(account)}</Text>
        </View>
        <Pressable onPress={onClose} style={styles.iconButton} accessibilityRole="button" accessibilityLabel="Close transaction details"><X size={18} color={COLORS.blueDark} /></Pressable>
      </View>
      <View style={styles.segmented}>
        <Pressable style={[styles.segment, mode === 'categorize' && styles.segmentActive]} onPress={() => setMode('categorize')}><Text style={[styles.segmentText, mode === 'categorize' && styles.segmentTextActive]}>Categorize</Text></Pressable>
        <Pressable style={[styles.segment, mode === 'match' && styles.segmentActive]} onPress={() => setMode('match')}><Text style={[styles.segmentText, mode === 'match' && styles.segmentTextActive]}>Match</Text></Pressable>
      </View>
      {mode === 'categorize' ? (
        <View>
          <Text style={styles.fieldLabel}>Payment Method</Text>
          <SelectField value={paymentMethod} options={['Debit Card', 'Credit Card', 'Cash', 'ACH', 'Check']} onChange={setPaymentMethod} />
          <Text style={styles.fieldLabel}>Bank Memo</Text>
          <View style={styles.readOnlyField}><Text style={styles.readOnlyText}>{transaction.original_description ?? transaction.description}</Text></View>
          <Text style={styles.fieldLabel}>Category</Text>
          <View style={styles.readOnlyField}><Text style={styles.readOnlyText}>{categoryLabel(category)}</Text></View>
          <Text style={styles.fieldLabel}>Notes</Text>
          <TextInput value={notes} onChangeText={setNotes} placeholder="Add notes…" placeholderTextColor={COLORS.lightMuted} style={styles.notes} multiline textAlignVertical="top" />
          <Text style={styles.fieldLabel}>Receipt / Files</Text>
          <View style={styles.uploadBox}><Upload size={22} color={COLORS.lightMuted} /><Text style={styles.uploadTitle}>Add a receipt or file</Text><Text style={styles.uploadHint}>File connection will be added later.</Text></View>
          <View style={styles.detailActions}>
            <Pressable style={styles.primaryAction} onPress={() => void (status === 'posted' ? saveDetails() : onPost())}><Text style={styles.primaryActionText}>{status === 'posted' ? 'Save' : 'Post'}</Text></Pressable>
            <Pressable style={styles.darkAction} onPress={() => onSecondaryAction('split')}><Text style={styles.darkActionText}>Split</Text></Pressable>
            <Pressable style={styles.darkAction} onPress={() => onSecondaryAction('rule')}><Text style={styles.darkActionText}>Create Rule</Text></Pressable>
            <Pressable style={styles.darkAction} onPress={() => void onExclude()}><Text style={styles.darkActionText}>Exclude</Text></Pressable>
          </View>
          <Pressable style={styles.saveDetails} onPress={() => void saveDetails()} disabled={saving}><Text style={styles.saveDetailsText}>{saving ? 'Saving…' : 'Save details'}</Text></Pressable>
        </View>
      ) : (
        <View style={styles.matchState}>
          <FileText size={28} color={COLORS.blueDark} />
          <Text style={styles.matchTitle}>Match this transaction</Text>
          <Text style={styles.matchCopy}>Choose a related transfer or imported transaction from the same household to connect this activity.</Text>
          <Pressable style={styles.matchButton} onPress={() => onSecondaryAction('rule')}><Text style={styles.matchButtonText}>Find matching activity</Text></Pressable>
        </View>
      )}
      <Pressable style={styles.editLink} onPress={onEdit}><Pencil size={16} color={COLORS.blueDark} /><Text style={styles.editLinkText}>Edit all transaction fields</Text></Pressable>
      <Text style={styles.amount}>{transaction.type === 'income' ? '+' : '-'}{formatCurrency(Math.abs(transaction.amount))}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: COLORS.border, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 18 },
  detailHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  detailHeading: { flex: 1 },
  detailTitle: { fontFamily: 'Inter-SemiBold', fontSize: 16, color: COLORS.text },
  detailMeta: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.muted, marginTop: 4 },
  iconButton: { width: 32, height: 32, borderRadius: 10, backgroundColor: COLORS.blueSoft, alignItems: 'center', justifyContent: 'center' },
  segmented: { flexDirection: 'row', backgroundColor: COLORS.panel, borderRadius: 16, borderWidth: 1, borderColor: '#cbd5e1', padding: 7, marginBottom: 18 },
  segment: { flex: 1, minHeight: 48, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: COLORS.white },
  segmentText: { fontFamily: 'Inter-Medium', fontSize: 16, color: COLORS.muted },
  segmentTextActive: { fontFamily: 'Inter-SemiBold', color: COLORS.blueDark },
  fieldLabel: { fontFamily: 'Inter-Regular', fontSize: 15, color: COLORS.text, marginBottom: 7, marginTop: 8 },
  select: { minHeight: 50, borderRadius: 13, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectText: { fontFamily: 'Inter-Regular', fontSize: 15, color: COLORS.text },
  placeholder: { color: COLORS.lightMuted },
  optionList: { marginTop: 5, borderRadius: 11, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white, overflow: 'hidden' },
  option: { paddingHorizontal: 14, paddingVertical: 12 },
  optionText: { fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.text },
  readOnlyField: { minHeight: 50, borderRadius: 13, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: COLORS.background },
  readOnlyText: { fontFamily: 'Inter-Regular', fontSize: 15, color: COLORS.muted },
  notes: { minHeight: 92, borderRadius: 13, borderWidth: 1, borderColor: COLORS.border, padding: 14, fontFamily: 'Inter-Regular', fontSize: 15, color: COLORS.text },
  uploadBox: { minHeight: 112, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: '#cbd5e1', alignItems: 'center', justifyContent: 'center', padding: 14, backgroundColor: COLORS.background },
  uploadTitle: { fontFamily: 'Inter-Medium', fontSize: 14, color: COLORS.muted, marginTop: 7 },
  uploadHint: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted, marginTop: 3 },
  detailActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  primaryAction: { minHeight: 42, paddingHorizontal: 18, borderRadius: 22, backgroundColor: COLORS.blue, alignItems: 'center', justifyContent: 'center' },
  primaryActionText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.white },
  darkAction: { minHeight: 42, paddingHorizontal: 16, borderRadius: 22, backgroundColor: COLORS.primaryDark, alignItems: 'center', justifyContent: 'center' },
  darkActionText: { fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.white },
  saveDetails: { alignItems: 'center', paddingVertical: 13 },
  saveDetailsText: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.blueDark },
  matchState: { alignItems: 'center', paddingVertical: 22, paddingHorizontal: 14 },
  matchTitle: { fontFamily: 'Inter-SemiBold', fontSize: 17, color: COLORS.text, marginTop: 10 },
  matchCopy: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 20, color: COLORS.muted, textAlign: 'center', marginTop: 7 },
  matchButton: { marginTop: 16, minHeight: 44, borderRadius: 22, paddingHorizontal: 18, backgroundColor: COLORS.blueSoft, alignItems: 'center', justifyContent: 'center' },
  matchButtonText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.blueDark },
  editLink: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingTop: 14 },
  editLinkText: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.blueDark },
  amount: { display: 'none' },
});
