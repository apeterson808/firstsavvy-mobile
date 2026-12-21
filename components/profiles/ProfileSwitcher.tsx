import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useProfile, type OpenProfile } from '@/context/ProfileContext';
import { Avatar } from '@/components/profiles/CanvasNodes';
import { COLORS } from '@/lib/theme';

function openProfileRoute(profile: OpenProfile): void {
  if (profile.kind === 'child' && profile.childId) {
    router.push({ pathname: '/(tabs)/kids/[id]', params: { id: profile.childId, kind: 'child' } });
    return;
  }
  if (profile.kind === 'workspace' && profile.workspaceProfile) {
    router.replace('/(tabs)');
  }
}

export default function ProfileSwitcher() {
  const {
    openProfiles,
    activeOpenProfileId,
    closeProfile,
    switchProfile,
    setActiveOpenProfile,
  } = useProfile();

  function selectProfile(profile: OpenProfile): void {
    setActiveOpenProfile(profile.id);
    if (profile.workspaceProfile) void switchProfile(profile.workspaceProfile);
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
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {openProfiles.map((profile) => {
          const isActive = profile.id === activeOpenProfileId;
          return (
            <View key={`${profile.kind}-${profile.id}`} style={styles.tab}>
              <TouchableOpacity
                style={[styles.avatarButton, isActive && styles.avatarButtonActive]}
                onPress={() => selectProfile(profile)}
                accessibilityLabel={`Open ${profile.label}`}
                activeOpacity={0.8}
              >
                <Avatar uri={profile.avatarUrl} name={profile.label} size={38} ringColor={isActive ? COLORS.blue : undefined} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => closeOpenProfile(profile)}
                accessibilityLabel={`Close ${profile.label}`}
                hitSlop={{ top: 5, bottom: 5, left: 5, right: 5 }}
                activeOpacity={0.8}
              >
                <X size={10} color={COLORS.white} strokeWidth={2.5} />
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  content: {
    minWidth: '100%',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 12,
  },
  tab: {
    position: 'relative',
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.input,
  },
  avatarButtonActive: {
    backgroundColor: COLORS.primarySoft,
  },
  closeButton: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.blueDark,
    borderWidth: 1.5,
    borderColor: COLORS.white,
  },
});
