import {
  View,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { HouseholdHeader } from '@/components/shell/HouseholdHeader';
import { AccountsPanel } from '@/components/banking/AccountsPanel';
import { TransactionsPanel } from '@/components/banking/TransactionsPanel';
import { SpendingPanel } from '@/components/banking/SpendingPanel';
import { RulesPanel } from '@/components/banking/RulesPanel';
import { useProfile } from '@/context/ProfileContext';
import { useAuth } from '@/context/AuthContext';
import { COLORS } from '@/lib/theme';

const TABS = ['spending', 'transactions', 'rules', 'accounts'] as const;
type TabKey = (typeof TABS)[number];

export default function BankingScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const { activeProfile } = useProfile();
  const { profile } = useAuth();
  const displayName = activeProfile?.display_name ?? profile?.display_name ?? 'Your Profile';
  const requestedTab = TABS.find((key) => key === tab);
  const activeTab: TabKey = requestedTab ?? 'spending';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <HouseholdHeader displayName={displayName} />
      <View style={styles.body}>
        {activeTab === 'spending' && <SpendingPanel />}
        {activeTab === 'transactions' && <TransactionsPanel />}
        {activeTab === 'rules' && <RulesPanel />}
        {activeTab === 'accounts' && <AccountsPanel />}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  body: { flex: 1, backgroundColor: COLORS.background },
});
