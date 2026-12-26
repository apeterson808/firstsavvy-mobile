import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, Menu } from 'lucide-react-native';
import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProfileSwitcher from '@/components/profiles/ProfileSwitcher';
import { SideMenu } from '@/components/shell/SideMenu';
import { COLORS } from '@/lib/theme';

// Shared household shell header: brand, alert bell, and the profile avatar that
// opens the profile switcher. Rendered at the top of every bottom-nav screen so
// switching tabs never hides the household context.
export function HouseholdHeader({ displayName, notificationDot = false }: { displayName: string; notificationDot?: boolean }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();
  return (
    <>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 10) + 2 }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => setMenuOpen(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Open menu"
          >
            <Menu size={19} color={COLORS.text} strokeWidth={2} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push('/(tabs)/profiles')}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Back to profiles canvas"
          >
            <View>
              <Text style={styles.brandTop}>FIRST</Text>
              <Text style={styles.brandBottom}>SAVVY</Text>
            </View>
          </TouchableOpacity>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.headerIconButton} onPress={() => router.push('/(tabs)/kids')} activeOpacity={0.8}>
            <Bell size={18} color={COLORS.text} strokeWidth={1.8} />
            {notificationDot && <View style={styles.notificationDot} />}
          </TouchableOpacity>
          <ProfileSwitcher activeName={displayName} />
        </View>
      </View>
      <SideMenu visible={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  header: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, elevation: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', maxWidth: 792, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, backgroundColor: 'transparent' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuButton: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border },
  brandTop: { fontFamily: 'Inter-Light', fontSize: 9, letterSpacing: 2, color: COLORS.lightMuted },
  brandBottom: { fontFamily: 'Nunito-ExtraBold', fontSize: 16, lineHeight: 19, letterSpacing: 1, color: COLORS.text },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerIconButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border },
  notificationDot: { position: 'absolute', top: 7, right: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.red },
});
