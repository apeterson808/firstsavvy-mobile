import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Check, ChevronDown, ChevronRight, LayoutGrid, Settings, X } from 'lucide-react-native';
import { useProfile, type OpenProfile } from '@/context/ProfileContext';
import { Avatar } from '@/components/profiles/CanvasNodes';
import { COLORS } from '@/lib/theme';

interface ProfileSwitcherProps {
  activeName?: string;
  notificationDot?: boolean;
}

interface AnchorFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface MenuPosition {
  top: number;
  left: number;
  pointerLeft: number;
}

const MENU_WIDTH = 288;
const SCREEN_MARGIN = 12;
const MENU_ESTIMATED_HEIGHT = 430;

function handleSelect(
  profile: OpenProfile,
  close: () => void,
  switchProfile: (p: NonNullable<OpenProfile['workspaceProfile']>) => Promise<void>,
  openProfile: (p: OpenProfile) => void,
): void {
  const isOpen = profile.kind === 'child';
  close();
  if (profile.workspaceProfile) {
    void switchProfile(profile.workspaceProfile);
    router.replace('/(tabs)');
    return;
  }
  if (!isOpen) openProfile(profile);
  if (profile.childId) {
    router.push({ pathname: '/(tabs)/kids/[id]', params: { id: profile.childId, kind: 'child' } });
  }
}

export default function ProfileSwitcher({ activeName, notificationDot }: ProfileSwitcherProps) {
  const { activeProfile, availableProfiles, activeOpenProfileId, switchProfile, openProfile } = useProfile();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const triggerRef = useRef<ComponentRef<typeof View> | null>(null);
  const [visible, setVisible] = useState(false);
  const [position, setPosition] = useState<MenuPosition>({ top: 60, left: SCREEN_MARGIN, pointerLeft: MENU_WIDTH - 26 });

  const householdProfile = availableProfiles.find(
    (profile) => profile.kind === 'workspace' && profile.workspaceProfile?.profile_type === 'household'
  );
  const activeOpen = availableProfiles.find((profile) => profile.id === activeOpenProfileId);
  const householdName = activeOpen?.kind === 'child'
    ? activeOpen.label
    : activeProfile?.household_name ?? householdProfile?.label ?? activeName ?? 'Household';

  function openMenu(): void {
    triggerRef.current?.measureInWindow((x: number, y: number, width: number, height: number) => {
      const left = Math.max(
        SCREEN_MARGIN,
        Math.min(x + width / 2 - MENU_WIDTH / 2, screenWidth - MENU_WIDTH - SCREEN_MARGIN),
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

  return (
    <>
      <View ref={triggerRef} collapsable={false}>
        <TouchableOpacity
          style={styles.trigger}
          onPress={openMenu}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Choose household or profile, currently ${householdName}`}
        >
          <Text style={styles.triggerText} numberOfLines={1}>{householdName}</Text>
          <ChevronDown size={16} color={COLORS.text} strokeWidth={2} />
          {notificationDot && <View style={styles.notificationDot} />}
        </TouchableOpacity>
      </View>

      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)} statusBarTranslucent>
        <View style={styles.modalRoot}>
          <Pressable style={styles.backdrop} onPress={() => setVisible(false)} />
          <View style={[styles.pointer, { left: position.pointerLeft, top: position.top - 5 }]} />
          <View style={[styles.menu, { top: position.top, left: position.left }]}>
            <View style={styles.menuHeader}>
              <View>
                <Text style={styles.title}>Household</Text>
                <Text style={styles.subtitle}>Switch your household or family view</Text>
              </View>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setVisible(false)}
                activeOpacity={0.8}
                accessibilityLabel="Close profile menu"
              >
                <X size={16} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.profileList}
              contentContainerStyle={styles.list}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {availableProfiles.map((profile) => {
                const active = profile.id === activeOpenProfileId;
                return (
                  <TouchableOpacity
                    key={`${profile.kind}-${profile.id}`}
                    style={[styles.row, active && styles.rowActive]}
                    onPress={() => handleSelect(profile, () => setVisible(false), switchProfile, openProfile)}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${profile.label}`}
                  >
                    <Avatar uri={profile.avatarUrl} name={profile.label} size={34} />
                    <Text style={styles.rowName} numberOfLines={1}>{profile.label}</Text>
                    {active && <Check size={17} color={COLORS.blue} strokeWidth={2.5} />}
                  </TouchableOpacity>
                );
              })}
              {availableProfiles.length === 0 && (
                <Text style={styles.empty}>No profiles are available yet.</Text>
              )}
            </ScrollView>

            <View style={styles.divider} />
            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => { setVisible(false); router.push('/(tabs)/profiles'); }}
              activeOpacity={0.75}
            >
              <LayoutGrid size={17} color={COLORS.blueDark} />
              <Text style={styles.actionText}>View Canvas</Text>
              <ChevronRight size={17} color={COLORS.lightMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => { setVisible(false); router.push('/(tabs)/user-settings'); }}
              activeOpacity={0.75}
            >
              <Settings size={17} color={COLORS.blueDark} />
              <Text style={styles.actionText}>User Settings</Text>
              <ChevronRight size={17} color={COLORS.lightMuted} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: 40,
    maxWidth: 260,
    paddingHorizontal: 12,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.78)',
    borderWidth: 1,
    borderColor: '#c4d7e4',
  },
  triggerText: { maxWidth: 210, fontFamily: 'Nunito-ExtraBold', fontSize: 15, color: COLORS.text },
  notificationDot: { position: 'absolute', top: 3, right: 5, width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.red, borderWidth: 2, borderColor: COLORS.paleBlue },
  modalRoot: { flex: 1 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(15, 23, 42, 0.12)' },
  pointer: {
    position: 'absolute', width: 14, height: 14, backgroundColor: COLORS.white,
    transform: [{ rotate: '45deg' }], borderRadius: 3, zIndex: 1,
  },
  menu: {
    position: 'absolute', width: MENU_WIDTH, maxHeight: 470, backgroundColor: COLORS.white,
    borderRadius: 18, borderWidth: 1, borderColor: '#dbe5ef', overflow: 'hidden', zIndex: 2,
    shadowColor: '#19324d', shadowOpacity: 0.2, shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 }, elevation: 12,
  },
  menuHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 11,
    borderBottomWidth: 1, borderBottomColor: '#e8eef4',
  },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 18, color: COLORS.text },
  subtitle: { fontFamily: 'Nunito-Regular', fontSize: 11, color: COLORS.muted, marginTop: 1 },
  closeButton: {
    width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.input,
  },
  profileList: { maxHeight: 300 },
  list: { padding: 10, gap: 5 },
  row: {
    minHeight: 48, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 11,
    borderWidth: 1, borderColor: 'transparent', backgroundColor: COLORS.white,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  rowActive: { backgroundColor: COLORS.blueSoft, borderColor: COLORS.blue },
  rowName: { flex: 1, fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.text },
  empty: { padding: 20, fontFamily: 'Nunito-Regular', fontSize: 13, color: COLORS.muted, textAlign: 'center' },
  divider: { height: 1, marginHorizontal: 16, backgroundColor: '#e8eef4' },
  actionRow: { minHeight: 43, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  actionText: { flex: 1, fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.text },
});
