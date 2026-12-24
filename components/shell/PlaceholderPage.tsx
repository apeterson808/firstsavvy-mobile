import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExternalLink } from 'lucide-react-native';
import { HouseholdHeader } from '@/components/shell/HouseholdHeader';
import { useProfile } from '@/context/ProfileContext';
import { useAuth } from '@/context/AuthContext';
import { COLORS } from '@/lib/theme';

const WEB_APP_URL = 'https://first-savvy.vercel.app';

const PLACEHOLDER_PATHS: Record<string, string> = {
  'Credit Score': '/CreditScore',
  Investments: '/Investments',
  'Planning & Saving': '/Goals',
  'Estate Planning': '/EstatePlanning',
  Integrations: '/Integrations',
  'Password Vault': '/PasswordVault',
  Affiliate: '/Affiliate',
};

export function PlaceholderPage({ title, icon }: { title: string; icon: React.ReactNode }) {
  const { activeProfile } = useProfile();
  const { profile } = useAuth();
  const displayName = activeProfile?.display_name ?? profile?.display_name ?? 'Your Profile';
  const webPath = PLACEHOLDER_PATHS[title] ?? '';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <HouseholdHeader displayName={displayName} />
      <View style={styles.body}>
        <View style={styles.card}>
          <View style={styles.iconWrap}>{icon}</View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.text}>
            This section is coming to mobile. Use it in the Savvy web app for now — everything you do there will show up on mobile automatically.
          </Text>
          <TouchableOpacity style={styles.button} onPress={() => void Linking.openURL(WEB_APP_URL + webPath)} activeOpacity={0.8}>
            <Text style={styles.buttonText}>Open in Web App</Text>
            <ExternalLink size={15} color={COLORS.white} />
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  body: { flex: 1, justifyContent: 'center', padding: 24 },
  card: {
    backgroundColor: COLORS.white, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border,
    padding: 28, alignItems: 'center',
  },
  iconWrap: {
    width: 60, height: 60, borderRadius: 30, backgroundColor: COLORS.blueSoft,
    justifyContent: 'center', alignItems: 'center', marginBottom: 16,
  },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 22, color: COLORS.text, marginBottom: 8 },
  text: { fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.muted, textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  button: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.blue, paddingVertical: 12, paddingHorizontal: 22, borderRadius: 12,
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.white },
});
