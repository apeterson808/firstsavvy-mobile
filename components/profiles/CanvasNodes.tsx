import { Image, Text, View, StyleSheet, TouchableOpacity } from 'react-native';
import { Plus, Star, Lock, Briefcase } from 'lucide-react-native';
import { COLORS } from '@/lib/theme';

export const PERSON_NODE_W = 148;
export const PERSON_NODE_H = 146;
export const COUPLE_NODE_W = 248;
export const COUPLE_NODE_H = 140;
export const ADD_NODE_W = 80;
export const ADD_NODE_H = 68;
export const BUSINESS_NODE_W = 176;
export const BUSINESS_NODE_H = 140;

const AVATAR_COLORS = [COLORS.blue, '#14b8a6', '#f97316', '#6366f1', '#10b981'];

export function avatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase().slice(0, 2) || '?';
}

export function Avatar({
  uri,
  name,
  size,
  ringColor,
}: {
  uri?: string | null;
  name: string;
  size: number;
  ringColor?: string;
}) {
  const color = avatarColor(name);
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          borderWidth: ringColor ? 3 : 0,
          borderColor: ringColor ?? 'transparent',
        },
      ]}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: size - 6, height: size - 6, borderRadius: (size - 6) / 2 }} />
      ) : (
        <Text style={[styles.avatarText, { fontSize: size * 0.34 }]}>{initialsOf(name)}</Text>
      )}
    </View>
  );
}

export interface PersonNodeData {
  id: string;
  name: string;
  roleLabel: string;
  avatarUrl?: string | null;
  stars?: number;
  pending?: number;
  active?: boolean;
  locked?: boolean;
  isSelf?: boolean;
}

export function PersonNode({
  data,
  width = PERSON_NODE_W,
  height = PERSON_NODE_H,
  onPress,
}: {
  data: PersonNodeData;
  width?: number;
  height?: number;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[
        styles.node,
        {
          width,
          height,
          borderColor: data.active ? COLORS.text : COLORS.border,
          shadowColor: data.active ? COLORS.text : COLORS.text,
          shadowOpacity: data.active ? 0.25 : 0.06,
        },
      ]}
    >
      {!!data.pending && (
        <View style={styles.pendingBadge}>
          <Text style={styles.pendingText}>{data.pending > 9 ? '9+' : data.pending}</Text>
        </View>
      )}
      {data.active && <View style={styles.activeDot} />}
      <Avatar uri={data.avatarUrl} name={data.name} size={50} ringColor={data.active ? COLORS.text : undefined} />
      <Text style={styles.nodeName} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.78}>
        {data.name}
      </Text>
      <Text style={styles.nodeRole} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.78}>
        {data.roleLabel}
      </Text>
      <View style={styles.nodeMetaRow}>
        {!!data.stars && data.stars > 0 && (
          <View style={styles.starPill}>
            <Star size={10} color="#f59e0b" fill="#f59e0b" />
            <Text style={styles.starText}>{data.stars}</Text>
          </View>
        )}
        {!!data.pending && (
          <View style={styles.pendingPill}>
            <Text style={styles.pendingPillText}>{data.pending} pending</Text>
          </View>
        )}
        {data.locked && <Lock size={11} color={COLORS.lightMuted} />}
      </View>
    </TouchableOpacity>
  );
}

export function CoupleNode({
  selfName,
  selfAvatarUrl,
  spouseName,
  spouseAvatarUrl,
  householdName,
  active,
  onPress,
}: {
  selfName: string;
  selfAvatarUrl?: string | null;
  spouseName: string;
  spouseAvatarUrl?: string | null;
  householdName: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[
        styles.node,
        styles.coupleNode,
        {
          width: COUPLE_NODE_W,
          height: COUPLE_NODE_H,
          borderColor: active ? COLORS.blue : COLORS.border,
          shadowColor: active ? COLORS.blue : COLORS.text,
          shadowOpacity: active ? 0.25 : 0.06,
        },
      ]}
    >
      {active && <View style={styles.activeDot} />}
      <View style={styles.coupleAvatars}>
        <Avatar uri={selfAvatarUrl} name={selfName} size={52} ringColor={COLORS.white} />
        <View style={{ marginLeft: -12 }}>
          <Avatar uri={spouseAvatarUrl} name={spouseName} size={52} ringColor={COLORS.white} />
        </View>
      </View>
      <Text style={styles.nodeName} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.78}>
        {householdName || `${selfName} & ${spouseName}`}
      </Text>
      <Text style={styles.nodeRole}>Household</Text>
    </TouchableOpacity>
  );
}

export function BusinessNode({
  name,
  entityLabel,
  canManage,
  onPress,
}: {
  name: string;
  entityLabel: string;
  canManage: boolean;
  onPress?: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      style={[
        styles.node,
        {
          width: BUSINESS_NODE_W,
          height: BUSINESS_NODE_H,
          borderColor: '#fed7aa',
          opacity: canManage ? 1 : 0.55,
        },
      ]}
    >
      <View style={styles.bizIcon}>
        <Briefcase size={20} color="#ea580c" />
      </View>
      <Text style={styles.nodeName} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.78}>
        {name}
      </Text>
      <Text style={styles.nodeRole} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.78}>
        {entityLabel || 'Business'}
      </Text>
    </TouchableOpacity>
  );
}

export function AddNode({ onPress }: { onPress: () => void }) {
  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={styles.addNode}>
      <View style={styles.addNodeCircle}>
        <Plus size={24} color={COLORS.lightMuted} />
      </View>
      <Text style={styles.addNodeText}>Add Profile</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  node: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 3,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    elevation: 3,
  },
  coupleNode: { paddingVertical: 12 },
  coupleAvatars: { flexDirection: 'row', alignItems: 'center' },
  avatar: { justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  avatarText: { fontFamily: 'Nunito-Bold', color: COLORS.white },
  bizIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#fff7ed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  nodeName: {
    width: '100%',
    fontFamily: 'Nunito-Bold',
    fontSize: 13,
    lineHeight: 16,
    color: COLORS.text,
    textAlign: 'center',
  },
  nodeRole: {
    width: '100%',
    fontFamily: 'Inter-Regular',
    fontSize: 10,
    lineHeight: 13,
    color: COLORS.lightMuted,
    textAlign: 'center',
    textTransform: 'capitalize',
  },
  nodeMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 16, maxWidth: '100%' },
  starPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#fffbeb',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
  },
  starText: { fontFamily: 'Inter-SemiBold', fontSize: 10, color: '#b45309' },
  pendingPill: { backgroundColor: COLORS.input, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 10 },
  pendingPillText: { fontFamily: 'Inter-Medium', fontSize: 9, color: COLORS.muted },
  pendingBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.red,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pendingText: { fontFamily: 'Inter-Bold', fontSize: 10, color: COLORS.white },
  activeDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.text,
  },
  addNode: { alignItems: 'center', justifyContent: 'center', gap: 5 },
  addNodeCircle: {
    width: ADD_NODE_W,
    height: ADD_NODE_H,
    borderRadius: 22,
    backgroundColor: COLORS.white,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addNodeText: { fontFamily: 'Inter-Medium', fontSize: 11, color: COLORS.muted },
});
