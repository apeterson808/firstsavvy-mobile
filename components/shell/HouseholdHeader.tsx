import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Menu } from 'lucide-react-native';
import { useState } from 'react';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProfileSwitcher from '@/components/profiles/ProfileSwitcher';
import { SideMenu } from '@/components/shell/SideMenu';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { COLORS } from '@/lib/theme';

export function HouseholdHeader({ displayName, notificationDot = false, onMenuPress }: { displayName: string; notificationDot?: boolean; onMenuPress?: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const { headerVisible, bottomNavSuppress } = useAppNavigation();
  const chromeShown = headerVisible && !bottomNavSuppress;
  const chromeStyle = useAnimatedStyle(() => ({
    opacity: withTiming(chromeShown ? 1 : 0, { duration: 180 }),
    transform: [{ translateY: withTiming(chromeShown ? 0 : -160, { duration: 220 }) }],
  }), [chromeShown]);

  return (
    <>
      <Animated.View pointerEvents={chromeShown ? 'auto' : 'none'} style={[styles.headerWrap, chromeStyle]}>
        <View style={[styles.headerInner, { paddingTop: Math.max(insets.top, 10) + 2 }]}> 
          <View style={styles.headerSide}>
            <TouchableOpacity
              style={styles.menuButton}
              onPress={() => { if (onMenuPress) onMenuPress(); else setMenuOpen(true); }}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Open menu"
            >
              <Menu size={20} color={COLORS.text} strokeWidth={2} />
            </TouchableOpacity>
          </View>
          <View style={styles.headerCenter}>
            <ProfileSwitcher activeName={displayName} notificationDot={notificationDot} />
          </View>
          <View style={styles.headerSide} />
        </View>
      </Animated.View>
      <SideMenu visible={!onMenuPress && menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  headerWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    elevation: 20,
  },
  headerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 792,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: 'transparent',
  },
  headerSide: { width: 40, alignItems: 'flex-start' },
  headerCenter: { flex: 1, minWidth: 0, alignItems: 'center' },
  menuButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.78)', borderWidth: 1, borderColor: '#c4d7e4' },
});
