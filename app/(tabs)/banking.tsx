import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { HouseholdHeader } from '@/components/shell/HouseholdHeader';
import { AccountsPanel } from '@/components/banking/AccountsPanel';
import { TransactionsPanel } from '@/components/banking/TransactionsPanel';
import { RulesPanel } from '@/components/banking/RulesPanel';
import { useProfile } from '@/context/ProfileContext';
import { useAuth } from '@/context/AuthContext';
import { COLORS } from '@/lib/theme';

const TABS = [
  { key: 'spending', label: 'Spending' },
  { key: 'transactions', label: 'Transactions' },
  { key: 'rules', label: 'Rules' },
  { key: 'accounts', label: 'Accounts' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

export default function BankingScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const { activeProfile } = useProfile();
  const { profile } = useAuth();
  const displayName = activeProfile?.display_name ?? profile?.display_name ?? 'Your Profile';
  const [activeTab, setActiveTab] = useState<TabKey>('spending');

  useEffect(() => {
    const requested = TABS.find((t) => t.key === tab);
    if (requested) setActiveTab(requested.key);
  }, [tab]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <HouseholdHeader displayName={displayName} />
      <View style={styles.tabRow}>
        {TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tabButton, activeTab === t.key && styles.tabButtonActive]}
            onPress={() => setActiveTab(t.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === t.key }}
            activeOpacity={0.75}
          >
            <Text style={[styles.tabText, activeTab === t.key && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View style={styles.body}>
        {activeTab === 'spending' && <TransactionsPanel />}
        {activeTab === 'transactions' && <TransactionsPanel />}
        {activeTab === 'rules' && <RulesPanel />}
        {activeTab === 'accounts' && <AccountsPanel />}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  tabRow: {
    flexDirection: 'row', gap: 8,
    paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12,
  },
  tabButton: {
    paddingVertical: 7, paddingHorizontal: 16,
    borderRadius: 20, backgroundColor: COLORS.white,
    borderWidth: 1, borderColor: COLORS.border,
  },
  tabButtonActive: { backgroundColor: COLORS.blue, borderColor: COLORS.blue },
  tabText: { fontFamily: 'Inter-Medium', fontSize: 13, color: COLORS.muted },
  tabTextActive: { fontFamily: 'Inter-SemiBold', color: COLORS.white },
  body: { flex: 1 },
});
