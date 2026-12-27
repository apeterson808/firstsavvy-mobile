import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { HouseholdHeader } from '@/components/shell/HouseholdHeader';
import { useAuth } from '@/context/AuthContext';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { COLORS } from '@/lib/theme';

export default function UserSettingsScreen() {
  const { user, profile, signOut } = useAuth();
  const { reportScroll } = useAppNavigation();
  const displayName = profile?.display_name ?? 'Your Profile';

  return (
    <View style={styles.safe}>
      <HouseholdHeader displayName={displayName} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        onScroll={(event) => reportScroll(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
      >
        <Text style={styles.title}>User Settings</Text>
        <Text style={styles.subtitle}>These settings belong to your personal account, not the profile you are viewing.</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Account</Text>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.email}>{user?.email ?? 'No email available'}</Text>
        </View>
        <TouchableOpacity style={styles.signOutButton} onPress={() => void signOut()} activeOpacity={0.8}>
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingHorizontal: 20, paddingTop: 108, paddingBottom: 48 },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 26, color: COLORS.text },
  subtitle: { marginTop: 6, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, color: COLORS.muted },
  card: { marginTop: 24, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white },
  label: { fontFamily: 'Inter-SemiBold', fontSize: 11, letterSpacing: 0.8, textTransform: 'uppercase', color: COLORS.lightMuted },
  name: { marginTop: 10, fontFamily: 'Nunito-Bold', fontSize: 18, color: COLORS.text },
  email: { marginTop: 3, fontFamily: 'Inter-Regular', fontSize: 13, color: COLORS.muted },
  signOutButton: { marginTop: 24, minHeight: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.errorSoft, borderWidth: 1, borderColor: COLORS.red },
  signOutText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.red },
});
