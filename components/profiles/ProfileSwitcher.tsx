import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Check, ChevronRight, LayoutGrid, Settings, X } from 'lucide-react-native';
import { useProfile, type OpenProfile } from '@/context/ProfileContext';
import { Avatar } from '@/components/profiles/CanvasNodes';
import { COLORS } from '@/lib/theme';

interface ProfileSwitcherProps {
  /** Name shown on the avatar when the active tab isn't a known profile (e.g. contact view). */
  activeName?: string;
  activeAvatarUrl?: string | null;
}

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

export default function ProfileSwitcher({ activeName, activeAvatarUrl }: ProfileSwitcherProps) {
  const { availableProfiles, activeOpenProfileId, switchProfile, openProfile } = useProfile();
  const [visible, setVisible] = useState(false);

  const activeTab = availableProfiles.find((profile) => profile.id === activeOpenProfileId);
  const name = activeTab?.label ?? activeName ?? 'Profile';
  const avatarUrl = activeTab?.avatarUrl ?? activeAvatarUrl ?? null;

  return (
    <>
      <TouchableOpacity
        style={styles.trigger}
        onPress={() => setVisible(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`Switch profile, currently ${name}`}
      >
        <Avatar uri={avatarUrl} name={name} size={36} />
      </TouchableOpacity>

      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)} statusBarTranslucent>
        <View style={styles.modalRoot}>
          <Pressable style={styles.backdrop} onPress={() => setVisible(false)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.title}>Profiles</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setVisible(false)}
                activeOpacity={0.8}
                accessibilityLabel="Close profile menu"
              >
                <X size={18} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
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
                    <Avatar uri={profile.avatarUrl} name={profile.label} size={40} />
                    <Text style={styles.rowName} numberOfLines={1}>{profile.label}</Text>
                    {active && <Check size={18} color={COLORS.blue} strokeWidth={2.5} />}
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
              <LayoutGrid size={18} color={COLORS.blueDark} />
              <Text style={styles.actionText}>Canvas</Text>
              <ChevronRight size={18} color={COLORS.lightMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionRow}
              onPress={() => { setVisible(false); router.push('/(tabs)/user-settings'); }}
              activeOpacity={0.75}
            >
              <Settings size={18} color={COLORS.blueDark} />
              <Text style={styles.actionText}>User Settings</Text>
              <ChevronRight size={18} color={COLORS.lightMuted} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { width: 36, height: 36, borderRadius: 18 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.42)' },
  sheet: {
    maxHeight: '78%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 24,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 20, color: COLORS.text },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.input,
  },
  list: { padding: 16, gap: 8 },
  row: {
    minHeight: 58,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowActive: { backgroundColor: COLORS.blueSoft, borderColor: COLORS.blue },
  rowName: { flex: 1, fontFamily: 'Nunito-SemiBold', fontSize: 15, color: COLORS.text },
  empty: { padding: 24, fontFamily: 'Nunito-Regular', fontSize: 14, color: COLORS.muted, textAlign: 'center' },
  divider: { height: 1, marginHorizontal: 20, marginBottom: 4, backgroundColor: COLORS.border },
  actionRow: { minHeight: 52, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionText: { flex: 1, fontFamily: 'Nunito-SemiBold', fontSize: 15, color: COLORS.text },
});
