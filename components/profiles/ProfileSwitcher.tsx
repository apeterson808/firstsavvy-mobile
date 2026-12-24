import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, Plus, X } from 'lucide-react-native';
import { useProfile, type OpenProfile } from '@/context/ProfileContext';
import { Avatar } from '@/components/profiles/CanvasNodes';
import { COLORS } from '@/lib/theme';

const TAB_BAND = COLORS.shell;
const TAB_INACTIVE = COLORS.tabInactive;
const TAB_LINE = COLORS.border;

function openProfileRoute(profile: OpenProfile): void {
  if (profile.kind === 'child' && profile.childId) {
    router.push({ pathname: '/(tabs)/kids/[id]', params: { id: profile.childId, kind: 'child' } });
    return;
  }
  if (profile.kind === 'workspace' && profile.workspaceProfile) {
    router.replace('/(tabs)');
  }
}

function profileTypeLabel(profile: OpenProfile): string {
  if (profile.kind === 'child') return 'Child profile';
  if (profile.workspaceProfile?.profile_type === 'household') return 'Household profile';
  if (profile.workspaceProfile?.profile_type === 'business') return 'Business profile';
  return 'Personal profile';
}

export default function ProfileSwitcher() {
  const {
    openProfiles,
    availableProfiles,
    activeOpenProfileId,
    closeProfile,
    openProfile,
    switchProfile,
    setActiveOpenProfile,
  } = useProfile();
  const [pickerVisible, setPickerVisible] = useState(false);

  function selectProfile(profile: OpenProfile): void {
    const isOpen = openProfiles.some((item) => item.id === profile.id);
    setPickerVisible(false);
    if (profile.workspaceProfile) {
      void switchProfile(profile.workspaceProfile);
    } else if (!isOpen) {
      openProfile(profile);
    } else {
      setActiveOpenProfile(profile.id);
    }
    openProfileRoute(profile);
  }

  function closeOpenProfile(profile: OpenProfile): void {
    const isActive = profile.id === activeOpenProfileId;
    const remaining = openProfiles.filter((item) => item.id !== profile.id);
    closeProfile(profile.id);
    if (!isActive) return;

    const next = remaining[remaining.length - 1] ?? null;
    if (next) {
      selectProfile(next);
    } else {
      router.replace('/(tabs)/profiles');
    }
  }

  if (openProfiles.length === 0) return null;

  return (
    <>
      <View style={styles.wrap}>
        <View style={styles.bottomLine} pointerEvents="none" />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          {openProfiles.map((profile) => {
            const isActive = profile.id === activeOpenProfileId;
            return (
              <View
                key={`${profile.kind}-${profile.id}`}
                style={[styles.tab, isActive && styles.tabActive]}
              >
                <TouchableOpacity
                  style={styles.tabLabelButton}
                  onPress={() => selectProfile(profile)}
                  accessibilityLabel={`Open ${profile.label}`}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[styles.tabLabel, isActive && styles.tabLabelActive]}
                    numberOfLines={1}
                  >
                    {profile.label}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={() => closeOpenProfile(profile)}
                  accessibilityLabel={`Close ${profile.label}`}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  activeOpacity={0.7}
                >
                  <X size={11} color={isActive ? COLORS.blueDark : COLORS.textSubtle} strokeWidth={2.5} />
                </TouchableOpacity>
              </View>
            );
          })}
          <TouchableOpacity
            style={styles.launcherButton}
            onPress={() => setPickerVisible(true)}
            accessibilityLabel="Open another profile"
            activeOpacity={0.8}
          >
            <Plus size={16} color={COLORS.blueDark} strokeWidth={2.2} />
          </TouchableOpacity>
        </ScrollView>
      </View>

      <Modal
        visible={pickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPickerVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalBackdropTouch} onPress={() => setPickerVisible(false)} activeOpacity={1} />
          <View style={styles.pickerSheet}>
            <View style={styles.pickerHeader}>
              <View>
                <Text style={styles.pickerTitle}>Open a profile</Text>
                <Text style={styles.pickerSubtitle}>Choose a profile you can access.</Text>
              </View>
              <TouchableOpacity
                style={styles.pickerClose}
                onPress={() => setPickerVisible(false)}
                accessibilityLabel="Close profile picker"
                activeOpacity={0.8}
              >
                <X size={18} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.profileList} showsVerticalScrollIndicator={false}>
              {availableProfiles.map((profile) => {
                const isOpen = openProfiles.some((item) => item.id === profile.id);
                const isActive = profile.id === activeOpenProfileId;
                return (
                  <TouchableOpacity
                    key={`${profile.kind}-${profile.id}`}
                    style={[styles.profileOption, isActive && styles.profileOptionActive]}
                    onPress={() => selectProfile(profile)}
                    activeOpacity={0.75}
                  >
                    <Avatar uri={profile.avatarUrl} name={profile.label} size={42} />
                    <View style={styles.profileCopy}>
                      <Text style={styles.profileName} numberOfLines={1}>{profile.label}</Text>
                      <Text style={styles.profileType}>{profileTypeLabel(profile)}</Text>
                    </View>
                    {isOpen ? <Text style={styles.openLabel}>{isActive ? 'OPEN' : 'OPENED'}</Text> : <ChevronRight size={18} color={COLORS.lightMuted} />}
                  </TouchableOpacity>
                );
              })}
              {availableProfiles.length === 0 && <Text style={styles.emptyText}>No profiles are available yet.</Text>}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: TAB_BAND,
  },
  content: {
    minWidth: '100%',
    paddingHorizontal: 16,
    paddingTop: 6,
    gap: 5,
    alignItems: 'flex-end',
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 116,
    maxWidth: 150,
    height: 34,
    paddingLeft: 12,
    paddingRight: 6,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    backgroundColor: TAB_INACTIVE,
  },
  tabActive: {
    backgroundColor: COLORS.background,
    borderTopWidth: 1.5,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: TAB_LINE,
    borderBottomWidth: 0,
  },
  tabLabelButton: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  tabLabel: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 12.5,
    color: COLORS.textSubtle,
  },
  tabLabelActive: {
    color: COLORS.blueDark,
  },
  closeButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  launcherButton: {
    height: 34,
    minWidth: 40,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2,
    backgroundColor: TAB_LINE,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 24, 39, 0.42)',
    justifyContent: 'flex-end',
  },
  modalBackdropTouch: { flex: 1 },
  pickerSheet: {
    maxHeight: '72%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 24,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  pickerTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: 20, color: COLORS.text },
  pickerSubtitle: { marginTop: 2, fontFamily: 'Nunito-Regular', fontSize: 12, color: COLORS.muted },
  pickerClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.input,
  },
  profileList: { padding: 16, gap: 8 },
  profileOption: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  profileOptionActive: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.text },
  profileCopy: { flex: 1, minWidth: 0 },
  profileName: { fontFamily: 'Nunito-SemiBold', fontSize: 15, color: COLORS.text },
  profileType: { marginTop: 2, fontFamily: 'Nunito-Regular', fontSize: 12, color: COLORS.muted },
  openLabel: { fontFamily: 'Inter-SemiBold', fontSize: 10, color: COLORS.blueDark, letterSpacing: 0.5 },
  emptyText: { padding: 24, fontFamily: 'Nunito-Regular', fontSize: 14, color: COLORS.muted, textAlign: 'center' },
});
