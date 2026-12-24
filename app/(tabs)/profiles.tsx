import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import {
  Network,
  LayoutGrid,
  Settings,
  Plus,
  Star,
  CheckSquare,
  User,
  Mail,
  Check,
  X,
  ChevronRight,
  Home,
  Menu,
} from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useProfile, type WorkspaceProfile } from '@/context/ProfileContext';
import { useAppNavigation } from '@/context/AppNavigationContext';
import FamilyCanvas, {
  type CanvasMember,
  type CanvasChild,
  type CanvasInvitation,
  type CanvasBusiness,
} from '@/components/profiles/FamilyCanvas';
import { Avatar } from '@/components/profiles/CanvasNodes';
import ProfileSwitcher from '@/components/profiles/ProfileSwitcher';
import { AppNavigationToolbar } from '@/components/shell/AppNavigationToolbar';
import { SideMenu } from '@/components/shell/SideMenu';
import { COLORS } from '@/lib/theme';

const ROLE_LABELS: Record<string, string> = {
  spouse_partner: 'Spouse / Partner',
  sibling: 'Sibling',
  child_of_member: 'Adult Child',
  parent_of_member: 'Parent',
  caregiver_managed: 'Managed Care',
  other: 'Household Member',
};

interface HouseholdInvitation {
  id: string;
  relationship_type: string | null;
  inviter_profile: { display_name: string | null; household_name: string | null } | null;
}

export default function ProfilesScreen() {
  const { user } = useAuth();
  const { profiles, activeProfile, refreshProfiles, switchProfile, openProfile } = useProfile();
  const { refreshVersion, reportScroll } = useAppNavigation();

  const [viewMode, setViewMode] = useState<'web' | 'grid'>('web');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const [selfName, setSelfName] = useState('');
  const [selfAvatarUrl, setSelfAvatarUrl] = useState<string | null>(null);
  const [householdName, setHouseholdName] = useState('');
  const [members, setMembers] = useState<CanvasMember[]>([]);
  const [children, setChildren] = useState<CanvasChild[]>([]);
  const [invitations, setInvitations] = useState<CanvasInvitation[]>([]);
  const [businesses, setBusinesses] = useState<CanvasBusiness[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [hasProfile, setHasProfile] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [{ data: settings }, invRes] = await Promise.all([
        supabase.from('user_settings').select('display_name, avatar_url').eq('id', user.id).maybeSingle(),
        supabase
          .from('household_invitations')
          .select(
            'id, relationship_type, inviter_profile:profiles!household_invitations_inviter_profile_id_fkey(display_name, household_name)'
          )
          .eq('invitee_user_id', user.id)
          .eq('status', 'pending'),
      ]);
      setSelfName(settings?.display_name?.trim() || 'Me');
      setSelfAvatarUrl(settings?.avatar_url || null);

      const invs = (invRes.data ?? []) as unknown as HouseholdInvitation[];
      setInvitations(
        invs.map((i) => ({
          id: i.id,
          name:
            i.inviter_profile?.display_name ||
            i.inviter_profile?.household_name ||
            'Pending Invitation',
          roleLabel: ROLE_LABELS[i.relationship_type ?? ''] ?? 'Invitation',
        }))
      );

      // Working profile: owner or co-owner membership on a non-deleted personal/household profile
      const { data: memberships } = await supabase
        .from('profile_memberships')
        .select('profile_id, role, profile:profiles(id, display_name, profile_type, household_name, is_deleted)')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });

      const rows = (memberships ?? []) as {
        profile_id: string;
        role: string;
        profile: { id: string; display_name: string | null; profile_type: string; household_name: string | null; is_deleted: boolean | null }[] | null;
      }[];
      const valid = rows
        .map((m) => ({ row: m, p: Array.isArray(m.profile) ? m.profile[0] : m.profile }))
        .filter((m) => m.p && !m.p.is_deleted && ['personal', 'household'].includes(m.p.profile_type));
      const working = valid.find((m) => m.row.role === 'owner') ?? valid.find((m) => m.row.role === 'co_owner');

      if (!working || !working.p) {
        setHasProfile(false);
        setMembers([]);
        setChildren([]);
        setBusinesses([]);
        setHouseholdName('');
        return;
      }
      setHasProfile(true);
      const profileId = working.p.id;
      setHouseholdName(working.p.household_name || '');

      // Household members: linked contacts + synthesized co-owners
      const [{ data: linkedContacts }, { data: coOwnerRows }] = await Promise.all([
        supabase
          .from('contacts')
          .select('id, name, family_role, linked_user_id')
          .eq('profile_id', profileId)
          .not('family_role', 'is', null)
          .order('name', { ascending: true }),
        supabase
          .from('profile_memberships')
          .select('user_id, role')
          .eq('profile_id', profileId)
          .neq('role', 'owner')
          .neq('user_id', user.id),
      ]);

      const canvasMembers: CanvasMember[] = [];
      const seenUserIds = new Set<string>();
      for (const c of linkedContacts ?? []) {
        if (c.family_role === 'child') continue;
        if (c.linked_user_id === user.id) continue;
        if (c.linked_user_id) seenUserIds.add(c.linked_user_id);
        const isSpouse = (c.family_role ?? '') === 'spouse_partner';
        canvasMembers.push({
          id: c.id,
          name: c.name,
          roleLabel: ROLE_LABELS[c.family_role] ?? 'Household Member',
          avatarUrl: null,
          isSpouse,
        });
      }
      const coOwnerUserIds = (coOwnerRows ?? []).map((m) => m.user_id);
      for (const uid of coOwnerUserIds) {
        if (seenUserIds.has(uid)) continue;
        const { data: s } = await supabase
          .from('user_settings')
          .select('display_name, avatar_url')
          .eq('id', uid)
          .maybeSingle();
        canvasMembers.push({
          id: `membership-${uid}`,
          name: s?.display_name?.trim() || 'Household Member',
          roleLabel: 'Spouse / Partner',
          avatarUrl: s?.avatar_url || null,
          isSpouse: true,
        });
      }
      setMembers(canvasMembers);

      // Children under this household (and linked owners' profiles)
      const { data: kids } = await supabase
        .from('child_profiles')
        .select('id, child_name, first_name, display_name, avatar_url, stars_balance')
        .eq('parent_profile_id', profileId)
        .eq('is_active', true)
        .order('created_at', { ascending: true });

      let kidList = kids ?? [];
      if (kidList.length > 0) {
        const { data: pendingRows } = await supabase
          .from('task_completions')
          .select('child_profile_id, status')
          .in(
            'child_profile_id',
            kidList.map((k) => k.id)
          )
          .eq('status', 'pending');
        const counts: Record<string, number> = {};
        for (const r of pendingRows ?? []) {
          counts[r.child_profile_id] = (counts[r.child_profile_id] ?? 0) + 1;
        }
        setChildren(
          kidList.map((k) => ({
            id: k.id,
            name: k.display_name || k.first_name || k.child_name,
            avatarUrl: k.avatar_url,
            stars: k.stars_balance,
            pending: counts[k.id] ?? 0,
          }))
        );
        setPendingCount(Object.values(counts).reduce((a, b) => a + b, 0));
      } else {
        setChildren([]);
        setPendingCount(0);
      }

      // Businesses owned by this household (via memberships on business profiles)
      const { data: bizMemberships } = await supabase
        .from('profile_memberships')
        .select(
          'profile_id, role, can_manage, profile:profiles(id, display_name, profile_type, is_deleted)'
        )
        .eq('user_id', user.id)
        .eq('visible', true);

      const bizRows = (bizMemberships ?? []) as {
        profile_id: string;
        role: string;
        can_manage: boolean | null;
        profile: { id: string; display_name: string | null; profile_type: string; is_deleted: boolean | null }[] | null;
      }[];
      const bizList = bizRows
        .map((m) => ({ m, p: Array.isArray(m.profile) ? m.profile[0] : m.profile }))
        .filter((b) => b.p && !b.p.is_deleted && b.p.profile_type === 'business')
        .sort((a, b) => (a.p!.display_name ?? '').localeCompare(b.p!.display_name ?? ''));

      const canvasBiz: CanvasBusiness[] = [];
      for (const b of bizList) {
        const bizId = b.p!.id;
        let pct: number | null = null;
        try {
          const { data: ownerships } = await supabase
            .from('business_ownerships')
            .select('ownership_percentage, owner_type, household_profile_id')
            .eq('business_profile_id', bizId);
          const profileOwners = (ownerships ?? []).filter(
            (o) => o.owner_type === 'profile' && o.household_profile_id === profileId
          );
          const sum = profileOwners.reduce((acc, o) => acc + Number(o.ownership_percentage ?? 0), 0);
          pct = sum > 0 ? sum : null;
        } catch {
          pct = null;
        }
        canvasBiz.push({
          id: bizId,
          name: b.p!.display_name ?? 'Business',
          entityLabel: 'Business',
          ownershipPct: pct,
          canManage: b.m.role === 'owner' || !!b.m.can_manage,
        });
      }
      setBusinesses(canvasBiz);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user, refreshVersion]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAcceptInvitation = async (inv: CanvasInvitation) => {
    setRespondingId(inv.id);
    try {
      const { error } = await supabase.rpc('accept_household_invitation', { p_invitation_id: inv.id });
      if (error) throw error;
      await loadData();
      await refreshProfiles();
    } catch {
      // leave the invitation visible; errors surface on retry
    } finally {
      setRespondingId(null);
    }
  };

  const handleDeclineInvitation = async (inv: CanvasInvitation) => {
    setRespondingId(inv.id);
    try {
      await supabase.rpc('decline_household_invitation', { p_invitation_id: inv.id });
      setInvitations((prev) => prev.filter((i) => i.id !== inv.id));
      await refreshProfiles();
    } finally {
      setRespondingId(null);
    }
  };

  const handleOpenChild = (child: CanvasChild) => {
    openProfile({ id: child.id, kind: 'child', label: child.name, avatarUrl: child.avatarUrl ?? null, childId: child.id });
    router.push({ pathname: '/(tabs)/kids/[id]', params: { id: child.id, kind: 'child' } });
  };

  const handleSwitchProfile = async (profile: WorkspaceProfile) => {
    setSwitcherOpen(false);
    await switchProfile(profile);
    router.replace('/(tabs)');
  };

  const activeProfileId = activeProfile?.id ?? null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerBrand}>
          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => setMenuOpen(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Open menu"
          >
            <Menu size={19} color={COLORS.text} strokeWidth={2} />
          </TouchableOpacity>
          <View>
            <Text style={styles.brandTop}>FIRST</Text>
            <Text style={styles.brandBottom}>SAVVY</Text>
          </View>
          <View style={styles.headerDivider} />
          <Text style={styles.headerTitle}>Profiles</Text>
        </View>
        <View style={styles.headerActions}>
          <View style={styles.viewToggle}>
            <TouchableOpacity
              style={[styles.toggleBtn, viewMode === 'web' && styles.toggleBtnActive]}
              onPress={() => setViewMode('web')}
            >
              <Network size={15} color={viewMode === 'web' ? COLORS.text : COLORS.muted} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleBtn, viewMode === 'grid' && styles.toggleBtnActive]}
              onPress={() => setViewMode('grid')}
            >
              <LayoutGrid size={15} color={viewMode === 'grid' ? COLORS.text : COLORS.muted} />
            </TouchableOpacity>
          </View>
          {hasProfile && (members.length > 0 || children.length > 0) && (
            <TouchableOpacity style={styles.settingsBtn} onPress={() => setSwitcherOpen(true)}>
              <Settings size={16} color={COLORS.muted} />
            </TouchableOpacity>
          )}
          {profiles.length > 1 && (
            <TouchableOpacity style={styles.switcherBtn} onPress={() => setSwitcherOpen(true)}>
              <Text style={styles.switcherBtnText} numberOfLines={1}>
                {activeProfile?.display_name || 'Switch'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
      <ProfileSwitcher />
      <AppNavigationToolbar />
      <SideMenu visible={menuOpen} onClose={() => setMenuOpen(false)} />

      {pendingCount > 0 && (
        <View style={styles.pendingBanner}>
          <CheckSquare size={14} color={COLORS.blueDark} />
          <Text style={styles.pendingBannerText}>
            {pendingCount} task completion{pendingCount > 1 ? 's' : ''} awaiting approval
          </Text>
        </View>
      )}

      {viewMode === 'web' ? (
        <FamilyCanvas
          selfProfile={hasProfile ? { id: activeProfileId ?? '', name: selfName, avatarUrl: selfAvatarUrl } : null}
          householdName={householdName}
          members={members}
          children={children}
          invitations={invitations}
          businesses={businesses}
          activeProfileId={activeProfileId}
          activeChildId={null}
          loading={loading}
          onOpenProfile={() => {
            if (activeProfile) {
              void switchProfile(activeProfile);
              router.replace('/(tabs)');
            }
          }}
          onOpenChild={handleOpenChild}
          onOpenMember={() => router.push('/(tabs)/kids')}
          onAddProfile={() => router.push('/(tabs)/kids')}
          onAcceptInvitation={handleAcceptInvitation}
        />
      ) : (
        <ScrollView
          style={styles.gridScroll}
          contentContainerStyle={styles.gridContent}
          onScroll={(event) => reportScroll(event.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData();
              }}
              tintColor={COLORS.blue}
            />
          }
        >
          {loading ? (
            <ActivityIndicator style={{ marginTop: 60 }} size="large" color={COLORS.blue} />
          ) : !hasProfile ? (
            <View style={styles.emptyState}>
              <Home size={40} color={COLORS.blue} />
              <Text style={styles.emptyTitle}>No profile yet</Text>
              <Text style={styles.emptyText}>
                Create your first financial profile from the web app, then it will appear here.
              </Text>
            </View>
          ) : (
            <>
              <Text style={styles.sectionLabel}>MY PROFILE</Text>
              {profiles.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.gridCard, activeProfileId === p.id && styles.gridCardActive]}
                  onPress={() => void handleSwitchProfile(p)}
                >
                  <Avatar uri={selfAvatarUrl} name={p.display_name || selfName} size={48} ringColor={activeProfileId === p.id ? COLORS.blue : undefined} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.gridName}>{p.display_name || selfName}</Text>
                    <Text style={styles.gridSub}>
                      {p.profile_type}
                      {p.role === 'co_owner' ? ' · Co-owner' : ''}
                    </Text>
                  </View>
                  {activeProfileId === p.id && <View style={styles.activeBadge} />}
                  <ChevronRight size={16} color={COLORS.lightMuted} />
                </TouchableOpacity>
              ))}

              {children.length > 0 && (
                <>
                  <Text style={styles.sectionLabel}>CHILDREN</Text>
                  {children.map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      style={styles.gridCard}
                      onPress={() => handleOpenChild(c)}
                    >
                      <Avatar uri={c.avatarUrl} name={c.name} size={48} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.gridName}>{c.name}</Text>
                        <Text style={styles.gridSub}>Child</Text>
                      </View>
                      {!!c.stars && c.stars > 0 && (
                        <View style={styles.starPill}>
                          <Star size={11} color="#f59e0b" fill="#f59e0b" />
                          <Text style={styles.starPillText}>{c.stars}</Text>
                        </View>
                      )}
                      {!!c.pending && c.pending > 0 && (
                        <View style={styles.pendingBadgeSmall}>
                          <Text style={styles.pendingBadgeText}>{c.pending}</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </>
              )}

              {members.length > 0 && (
                <>
                  <Text style={styles.sectionLabel}>HOUSEHOLD</Text>
                  {members.map((m) => (
                    <View key={m.id} style={styles.gridCard}>
                      <Avatar uri={m.avatarUrl} name={m.name} size={48} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.gridName}>{m.name}</Text>
                        <Text style={styles.gridSub}>{m.roleLabel}</Text>
                      </View>
                    </View>
                  ))}
                </>
              )}
            </>
          )}
        </ScrollView>
      )}

      {/* Pending invitation banners overlay the canvas in web view */}
      {viewMode === 'web' && invitations.length > 0 && (
        <View style={styles.invitationStack} pointerEvents="box-none">
          {invitations.map((inv) => (
            <View key={inv.id} style={styles.invitationCard}>
              <View style={styles.invitationIcon}>
                <Mail size={20} color={COLORS.blue} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.invitationText}>{inv.name} invited you to their household</Text>
                <Text style={styles.invitationSub}>{inv.roleLabel}</Text>
                <View style={styles.invitationActions}>
                  <TouchableOpacity
                    style={[styles.invBtn, styles.invBtnAccept]}
                    disabled={respondingId === inv.id}
                    onPress={() => void handleAcceptInvitation(inv)}
                  >
                    {respondingId === inv.id ? (
                      <ActivityIndicator size="small" color={COLORS.white} />
                    ) : (
                      <>
                        <Check size={13} color={COLORS.white} />
                        <Text style={styles.invBtnAcceptText}>Accept</Text>
                      </>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.invBtn, styles.invBtnDecline]}
                    disabled={respondingId === inv.id}
                    onPress={() => void handleDeclineInvitation(inv)}
                  >
                    <X size={13} color={COLORS.muted} />
                    <Text style={styles.invBtnDeclineText}>Decline</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Profile switcher modal */}
      <Modal visible={switcherOpen} transparent animationType="fade" onRequestClose={() => setSwitcherOpen(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setSwitcherOpen(false)}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Profiles</Text>
            {profiles.map((p) => (
              <TouchableOpacity
                key={p.id}
                style={[styles.modalRow, activeProfileId === p.id && styles.modalRowActive]}
                onPress={() => void handleSwitchProfile(p)}
              >
                <User size={16} color={COLORS.blue} />
                <Text style={styles.modalRowText}>{p.display_name || selfName}</Text>
                <Text style={styles.modalRowSub}>{p.profile_type}</Text>
                {activeProfileId === p.id && <View style={styles.activeDotSmall} />}
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.modalCancel} onPress={() => setSwitcherOpen(false)}>
              <Text style={styles.modalCancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerBrand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuButton: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  brandTop: { fontFamily: 'Inter-Light', fontSize: 8, color: COLORS.lightMuted, letterSpacing: 1 },
  brandBottom: { fontFamily: 'Inter-Bold', fontSize: 16, color: COLORS.text, letterSpacing: -0.3, lineHeight: 18 },
  headerDivider: { width: 1, height: 20, backgroundColor: COLORS.border },
  headerTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: COLORS.blueDark },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: COLORS.input,
    borderRadius: 9,
    padding: 2,
    gap: 2,
  },
  toggleBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 7 },
  toggleBtnActive: { backgroundColor: COLORS.white, shadowColor: COLORS.text, shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  settingsBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  switcherBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.blue,
    maxWidth: 120,
  },
  switcherBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.white },
  pendingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.blueSoft,
    marginHorizontal: 16,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  pendingBannerText: { fontFamily: 'Inter-Medium', fontSize: 12, color: COLORS.blueDark },
  gridScroll: { flex: 1 },
  gridContent: { padding: 16, paddingBottom: 40 },
  sectionLabel: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 10,
    color: COLORS.lightMuted,
    letterSpacing: 1.2,
    marginBottom: 8,
    marginTop: 8,
  },
  gridCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 10,
  },
  gridCardActive: { borderColor: COLORS.blue, borderWidth: 1.5 },
  gridName: { fontFamily: 'Nunito-Bold', fontSize: 15, color: COLORS.text },
  gridSub: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.lightMuted, textTransform: 'capitalize', marginTop: 2 },
  activeBadge: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.blue, marginRight: 6 },
  starPill: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#fffbeb', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 },
  starPillText: { fontFamily: 'Inter-SemiBold', fontSize: 11, color: '#b45309' },
  pendingBadgeSmall: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.red,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pendingBadgeText: { fontFamily: 'Inter-Bold', fontSize: 10, color: COLORS.white },
  invitationStack: { position: 'absolute', left: 16, right: 16, bottom: 20 },
  invitationCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: COLORS.white,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: COLORS.blue,
    padding: 14,
    marginBottom: 8,
    shadowColor: COLORS.text,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  invitationIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.blueSoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  invitationText: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.text, lineHeight: 18 },
  invitationSub: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted, marginTop: 1 },
  invitationActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  invBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
  },
  invBtnAccept: { backgroundColor: COLORS.blue },
  invBtnAcceptText: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.white },
  invBtnDecline: { backgroundColor: COLORS.input },
  invBtnDeclineText: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.muted },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.4)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 32,
  },
  modalTitle: { fontFamily: 'Nunito-Bold', fontSize: 18, color: COLORS.text, marginBottom: 12 },
  modalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  modalRowActive: { backgroundColor: COLORS.blueSoft },
  modalRowText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.text, flex: 1 },
  modalRowSub: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted, textTransform: 'capitalize' },
  activeDotSmall: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.blue },
  modalCancel: { marginTop: 8, alignItems: 'center', paddingVertical: 12 },
  modalCancelText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.muted },
  emptyState: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 32, gap: 8 },
  emptyTitle: { fontFamily: 'Nunito-Bold', fontSize: 20, color: COLORS.text },
  emptyText: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 21,
  },
});
