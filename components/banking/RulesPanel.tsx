import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Switch,
} from 'react-native';
import { Sparkles, SlidersHorizontal } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useProfile } from '@/context/ProfileContext';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { COLORS } from '@/lib/theme';

interface Rule {
  id: string;
  name: string;
  description: string | null;
  is_enabled: boolean;
  match_description_pattern: string | null;
  match_description_mode: string | null;
  match_money_direction: string | null;
  match_amount_exact: string | number | null;
  action_set_category_id: string | null;
  times_matched: number | null;
  times_accepted: number | null;
  times_rejected: number | null;
  last_matched_at: string | null;
}

export function RulesPanel() {
  const { activeProfile } = useProfile();
  const { refreshVersion, reportScroll } = useAppNavigation();
  const [rules, setRules] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => { load(); }, [activeProfile?.id, refreshVersion]);

  async function load() {
    if (!activeProfile) {
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from('transaction_rules')
      .select('id, name, description, is_enabled, match_description_pattern, match_description_mode, match_money_direction, match_amount_exact, action_set_category_id, times_matched, times_accepted, times_rejected, last_matched_at')
      .eq('profile_id', activeProfile.id)
      .order('name');
    setRules(data ?? []);
    setLoading(false);
    setRefreshing(false);
  }

  async function toggleRule(rule: Rule, enabled: boolean) {
    setTogglingId(rule.id);
    const { error } = await supabase
      .from('transaction_rules')
      .update({ is_enabled: enabled, updated_at: new Date().toISOString() })
      .eq('id', rule.id);
    if (!error) {
      setRules((current) => current.map((r) => (r.id === rule.id ? { ...r, is_enabled: enabled } : r)));
    }
    setTogglingId(null);
  }

  function describeRule(rule: Rule): string {
    const parts: string[] = [];
    if (rule.match_description_pattern) {
      const mode = rule.match_description_mode ?? 'contains';
      parts.push(mode === 'exact' ? `"${rule.match_description_pattern}"` : `contains "${rule.match_description_pattern}"`);
    }
    if (rule.match_amount_exact != null) parts.push(`amount $${rule.match_amount_exact}`);
    if (rule.match_money_direction) parts.push(rule.match_money_direction === 'money_in' ? 'money in' : 'money out');
    return parts.length > 0 ? parts.join(' · ') : 'Any transaction';
  }

  if (loading) {
    return (
      <View style={styles.loadingCenter}>
        <ActivityIndicator color={COLORS.blue} size="large" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.content}
      onScroll={(event) => reportScroll(event.nativeEvent.contentOffset.y)}
      scrollEventThrottle={16}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.blue} />}
    >
      {rules.map((rule, idx) => (
        <View key={rule.id} style={[styles.ruleCard, idx > 0 && styles.ruleBorder]}>
          <View style={styles.ruleIcon}>
            <SlidersHorizontal size={16} color={COLORS.blue} strokeWidth={1.9} />
          </View>
          <View style={styles.ruleInfo}>
            <Text style={styles.ruleName} numberOfLines={1}>{rule.name}</Text>
            <Text style={styles.ruleMatch} numberOfLines={1}>{describeRule(rule)}</Text>
            <View style={styles.ruleStatsRow}>
              <Text style={styles.ruleStat}>{rule.times_matched ?? 0} matched</Text>
              <Text style={styles.ruleStatDot}>·</Text>
              <Text style={styles.ruleStat}>{rule.times_accepted ?? 0} accepted</Text>
            </View>
          </View>
          <Switch
            value={rule.is_enabled}
            onValueChange={(value) => void toggleRule(rule, value)}
            disabled={togglingId === rule.id}
            trackColor={{ true: COLORS.blue, false: COLORS.border }}
            thumbColor={COLORS.white}
            accessibilityLabel={`Toggle rule ${rule.name}`}
          />
        </View>
      ))}

      {rules.length === 0 && (
        <View style={styles.emptyState}>
          <View style={styles.emptyIcon}>
            <Sparkles size={26} color={COLORS.blue} />
          </View>
          <Text style={styles.emptyTitle}>No Rules Yet</Text>
          <Text style={styles.emptyText}>
            Rules automatically categorize your transactions. Create them from the Savvy web app on the Banking page.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 108, paddingBottom: 40 },
  loadingCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 60 },
  ruleCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.white, padding: 16, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.border, marginBottom: 12,
  },
  ruleBorder: {},
  ruleIcon: {
    width: 40, height: 40, borderRadius: 12, backgroundColor: COLORS.blueSoft,
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  ruleInfo: { flex: 1, marginRight: 8 },
  ruleName: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: COLORS.text },
  ruleMatch: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.muted, marginTop: 2 },
  ruleStatsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  ruleStat: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted },
  ruleStatDot: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted },
  emptyState: { alignItems: 'center', padding: 60 },
  emptyIcon: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.blueSoft,
    justifyContent: 'center', alignItems: 'center', marginBottom: 14,
  },
  emptyTitle: { fontFamily: 'Nunito-Bold', fontSize: 20, color: COLORS.text, marginBottom: 8 },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.muted, textAlign: 'center', lineHeight: 22 },
});
