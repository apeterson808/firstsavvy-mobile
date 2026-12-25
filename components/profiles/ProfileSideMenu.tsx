import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Activity, ClipboardList, Gift, LayoutDashboard, SlidersHorizontal, X } from 'lucide-react-native';
import { COLORS } from '@/lib/theme';

// Slide-out menu dedicated to the child profile currently open in parent view.
// Mirrors the parent SideMenu look but lists only this child's sections, with
// Profile Settings pinned at the bottom for editing the profile.
export type ProfileSection = 'tasks' | 'rewards' | 'activity';

interface ProfileSideMenuProps {
  visible: boolean;
  onClose: () => void;
  name: string;
  avatarUrl: string | null;
  activeSection: ProfileSection;
  onSelectSection: (section: ProfileSection) => void;
  onOpenSettings: () => void;
}

const PANEL_WIDTH = 264;

export function ProfileSideMenu({ visible, onClose, name, avatarUrl, activeSection, onSelectSection, onOpenSettings }: ProfileSideMenuProps) {
  const slide = useRef(new Animated.Value(-PANEL_WIDTH)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const [rendered, setRendered] = useState(visible);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      Animated.parallel([
        Animated.timing(slide, { toValue: 0, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(backdropOpacity, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slide, { toValue: -PANEL_WIDTH, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
        Animated.timing(backdropOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start(() => setRendered(false));
    }
  }, [visible, slide, backdropOpacity]);

  const sectionItems: { key: ProfileSection | 'dashboard'; label: string; Icon: typeof Gift }[] = [
    { key: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { key: 'tasks', label: 'Tasks', Icon: ClipboardList },
    { key: 'rewards', label: 'Rewards', Icon: Gift },
    { key: 'activity', label: 'Activity', Icon: Activity },
  ];

  return (
    <Modal visible={rendered} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Animated.View style={[styles.backdropTouchWrap, { opacity: backdropOpacity }]}>
          <Pressable style={styles.backdropTouch} onPress={onClose} accessibilityLabel="Close menu" />
        </Animated.View>
        <Animated.View style={[styles.panel, { transform: [{ translateX: slide }] }]}>
          <View style={styles.header}>
            {avatarUrl ? (
              <Image source={{ uri: avatarUrl }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>{name.charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <View style={styles.headerText}>
              <Text style={styles.name} numberOfLines={1}>{name}</Text>
              <Text style={styles.role}>Parent view</Text>
            </View>
            <TouchableOpacity style={styles.closeButton} onPress={onClose} hitSlop={6} accessibilityRole="button" accessibilityLabel="Close menu">
              <X size={20} color={COLORS.sidebarMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.nav}>
            {sectionItems.map(({ key, label, Icon }) => {
              const active = key !== 'dashboard' && key === activeSection;
              return (
                <TouchableOpacity
                  key={key}
                  style={[styles.row, active && styles.rowActive]}
                  onPress={() => { onClose(); onSelectSection(key === 'dashboard' ? 'tasks' : key); }}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                >
                  <Icon size={17} color={active ? COLORS.white : COLORS.sidebarMuted} strokeWidth={1.8} />
                  <Text style={[styles.rowLabel, active && styles.rowLabelActive]} numberOfLines={1}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.settingsRow}
              onPress={() => { onClose(); onOpenSettings(); }}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Profile Settings"
            >
              <SlidersHorizontal size={17} color={COLORS.sidebarMuted} strokeWidth={1.8} />
              <Text style={styles.rowLabel} numberOfLines={1}>Profile Settings</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, flexDirection: 'row', backgroundColor: 'transparent' },
  backdropTouchWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)' },
  backdropTouch: { flex: 1 },
  panel: {
    width: PANEL_WIDTH,
    height: '100%',
    backgroundColor: COLORS.sidebar,
    paddingTop: 18,
    paddingBottom: 24,
    paddingHorizontal: 12,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 4, height: 0 },
    elevation: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, marginBottom: 20 },
  avatar: { width: 42, height: 42, borderRadius: 21, borderWidth: 2, borderColor: COLORS.accent },
  avatarFallback: { backgroundColor: COLORS.blue, alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { fontFamily: 'Nunito-ExtraBold', fontSize: 17, color: COLORS.white },
  headerText: { flex: 1 },
  name: { fontFamily: 'Nunito-Bold', fontSize: 15, color: COLORS.white },
  role: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.sidebarMuted, marginTop: 2 },
  closeButton: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  nav: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 8, marginBottom: 2, paddingVertical: 9, paddingHorizontal: 8 },
  rowActive: { backgroundColor: COLORS.sidebarActive },
  rowLabel: { fontFamily: 'Inter-Medium', fontSize: 13.5, color: COLORS.sidebarMuted, flex: 1 },
  rowLabelActive: { color: COLORS.white, fontFamily: 'Inter-SemiBold' },
  footer: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', paddingTop: 10 },
  settingsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 8, paddingVertical: 9, paddingHorizontal: 8 },
});
