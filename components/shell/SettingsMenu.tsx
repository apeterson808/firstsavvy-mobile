import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { LogOut, Settings } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { COLORS } from '@/lib/theme';

const MENU_WIDTH = 216;
const SCREEN_MARGIN = 12;
const MENU_ESTIMATED_HEIGHT = 116;

// Small anchored dropdown that opens from the header gear button, mirroring the
// profile switcher popover: right-aligned under the trigger with a pointer triangle.
export function SettingsMenu() {
  const { signOut } = useAuth();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const triggerRef = useRef<ComponentRef<typeof View> | null>(null);
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState({ top: 60, left: SCREEN_MARGIN, pointerLeft: MENU_WIDTH - 26 });

  function openMenu(): void {
    triggerRef.current?.measureInWindow((x: number, y: number, width: number, height: number) => {
      const left = Math.max(
        SCREEN_MARGIN,
        Math.min(x + width - MENU_WIDTH, screenWidth - MENU_WIDTH - SCREEN_MARGIN),
      );
      const belowTop = y + height + 8;
      const top = belowTop + MENU_ESTIMATED_HEIGHT > screenHeight - SCREEN_MARGIN
        ? Math.max(SCREEN_MARGIN, y - MENU_ESTIMATED_HEIGHT - 8)
        : belowTop;
      const pointerLeft = Math.max(16, Math.min(MENU_WIDTH - 28, x + width / 2 - left - 7));
      setPosition({ top, left, pointerLeft });
      setVisible(true);
    });
  }

  function goUserSettings(): void {
    setVisible(false);
    router.push('/(tabs)/user-settings');
  }

  function handleSignOut(): void {
    setVisible(false);
    void signOut();
  }

  return (
    <>
      <View ref={triggerRef} collapsable={false}>
        <TouchableOpacity
          style={styles.trigger}
          onPress={openMenu}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Open settings menu"
        >
          <Settings size={16} color={COLORS.muted} />
        </TouchableOpacity>
      </View>

      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)} statusBarTranslucent>
        <View style={styles.modalRoot}>
          <Pressable style={styles.backdrop} onPress={() => setVisible(false)} />
          <View style={[styles.pointer, { left: position.pointerLeft, top: position.top - 5 }]} />
          <View style={[styles.menu, { top: position.top, left: position.left }]}>
            <TouchableOpacity
              style={styles.row}
              onPress={goUserSettings}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="User settings"
            >
              <Settings size={16} color={COLORS.blueDark} />
              <Text style={styles.rowText}>User Settings</Text>
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity
              style={styles.row}
              onPress={handleSignOut}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Sign out"
            >
              <LogOut size={16} color={COLORS.red} />
              <Text style={[styles.rowText, { color: COLORS.red }]}>Sign out</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  modalRoot: { flex: 1 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(15, 23, 42, 0.12)' },
  pointer: {
    position: 'absolute', width: 14, height: 14, backgroundColor: COLORS.white,
    transform: [{ rotate: '45deg' }], borderRadius: 3, zIndex: 1,
  },
  menu: {
    position: 'absolute', width: MENU_WIDTH, backgroundColor: COLORS.white,
    borderRadius: 16, borderWidth: 1, borderColor: '#dbe5ef', overflow: 'hidden', zIndex: 2,
    shadowColor: '#19324d', shadowOpacity: 0.2, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 }, elevation: 12,
    paddingVertical: 6,
  },
  row: { minHeight: 44, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowText: { flex: 1, fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.text },
  divider: { height: 1, marginHorizontal: 12, marginVertical: 5, backgroundColor: '#e8eef4' },
});
