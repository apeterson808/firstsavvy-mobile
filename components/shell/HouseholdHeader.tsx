import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Bell } from 'lucide-react-native';
import ProfileSwitcher from '@/components/profiles/ProfileSwitcher';
import { AppNavigationToolbar } from '@/components/shell/AppNavigationToolbar';
import { COLORS } from '@/lib/theme';

function initials(name: string): string {
  return name
    .trim()
    .split(' ')
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// Shared household shell header: brand, alert bell, and profile avatar followed
// by the open-profile switcher. Rendered at the top of every bottom-nav screen
// so switching tabs never hides the household context.
export function HouseholdHeader({ displayName, notificationDot = false }: { displayName: string; notificationDot?: boolean }) {
  return (
    <>
      <View style={styles.header}>
        <View>
          <Text style={styles.brandTop}>FIRST</Text>
          <Text style={styles.brandBottom}>SAVVY</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.headerIconButton} onPress={() => router.push('/(tabs)/kids')} activeOpacity={0.8}>
            <Bell size={18} color={COLORS.text} strokeWidth={1.8} />
            {notificationDot && <View style={styles.notificationDot} />}
          </TouchableOpacity>
          <TouchableOpacity style={styles.headerAvatar} onPress={() => router.push('/(tabs)/profiles')} activeOpacity={0.8}>
            <Text style={styles.headerAvatarText}>{initials(displayName)}</Text>
          </TouchableOpacity>
        </View>
      </View>
      <ProfileSwitcher />
      <AppNavigationToolbar />
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', maxWidth: 792, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  brandTop: { fontFamily: 'Inter-Light', fontSize: 9, letterSpacing: 2, color: COLORS.lightMuted },
  brandBottom: { fontFamily: 'Nunito-ExtraBold', fontSize: 16, lineHeight: 19, letterSpacing: 1, color: COLORS.text },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerIconButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border },
  notificationDot: { position: 'absolute', top: 7, right: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.red },
  headerAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.blue },
  headerAvatarText: { fontFamily: 'Nunito-SemiBold', fontSize: 13, color: COLORS.white },
});
