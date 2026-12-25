import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

export interface WorkspaceProfile {
  id: string;
  display_name: string | null;
  profile_type: string;
  household_name: string | null;
  role: string;
}

export interface OpenProfile {
  id: string;
  kind: 'workspace' | 'child';
  label: string;
  avatarUrl: string | null;
  childId?: string;
  workspaceProfile?: WorkspaceProfile;
}

interface ProfileContextType {
  profiles: WorkspaceProfile[];
  activeProfile: WorkspaceProfile | null;
  openProfiles: OpenProfile[];
  availableProfiles: OpenProfile[];
  activeOpenProfileId: string | null;
  /** Non-null while the parent is previewing a child's exact kid experience. */
  childViewOf: OpenProfile | null;
  loading: boolean;
  refreshProfiles: () => Promise<void>;
  switchProfile: (profile: WorkspaceProfile) => Promise<void>;
  openProfile: (profile: OpenProfile) => void;
  closeProfile: (id: string) => void;
  setActiveOpenProfile: (id: string) => void;
  enterChildView: (profile: OpenProfile) => void;
  exitChildView: () => void;
}

const ProfileContext = createContext<ProfileContextType>({
  profiles: [],
  activeProfile: null,
  openProfiles: [],
  availableProfiles: [],
  activeOpenProfileId: null,
  childViewOf: null,
  loading: true,
  refreshProfiles: async () => {},
  switchProfile: async () => {},
  openProfile: () => {},
  closeProfile: () => {},
  setActiveOpenProfile: () => {},
  enterChildView: () => {},
  exitChildView: () => {},
});

const ACTIVE_KEY = 'savvy_active_profile_id';

interface MembershipRow {
  profile_id: string;
  role: string;
  profile:
    | {
        id: string;
        display_name: string | null;
        profile_type: string;
        household_name: string | null;
        is_deleted: boolean | null;
      }
    | { id: string; display_name: string | null; profile_type: string; household_name: string | null; is_deleted: boolean | null }[]
    | null;
}

function flattenProfile(p: MembershipRow['profile']) {
  if (!p) return null;
  return Array.isArray(p) ? (p[0] ?? null) : p;
}

function workspaceLabel(profile: WorkspaceProfile): string {
  return profile.profile_type === 'household'
    ? profile.household_name ?? profile.display_name ?? 'Household'
    : profile.display_name ?? profile.household_name ?? 'Profile';
}

function workspaceTab(profile: WorkspaceProfile): OpenProfile {
  return {
    id: profile.id,
    kind: 'workspace',
    label: workspaceLabel(profile),
    avatarUrl: null,
    workspaceProfile: profile,
  };
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<WorkspaceProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<WorkspaceProfile | null>(null);
  const [openProfiles, setOpenProfiles] = useState<OpenProfile[]>([]);
  const [availableProfiles, setAvailableProfiles] = useState<OpenProfile[]>([]);
  const [activeOpenProfileId, setActiveOpenProfileId] = useState<string | null>(null);
  const [childViewOf, setChildViewOf] = useState<OpenProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfiles = useCallback(async () => {
    if (!user) {
      setProfiles([]);
      setActiveProfile(null);
      setOpenProfiles([]);
      setChildViewOf(null);
      setAvailableProfiles([]);
      setActiveOpenProfileId(null);
      setChildViewOf(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('profile_memberships')
      .select(
        'profile_id, role, profile:profiles(id, display_name, profile_type, household_name, is_deleted)'
      )
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });

    if (error) {
      setLoading(false);
      return;
    }

    const rows = (data ?? []) as unknown as MembershipRow[];
    const allValid: WorkspaceProfile[] = rows
      .map((m) => {
        const p = flattenProfile(m.profile);
        if (!p || p.is_deleted) return null;
        return {
          id: p.id,
          display_name: p.display_name,
          profile_type: p.profile_type,
          household_name: p.household_name,
          role: m.role,
        };
      })
      .filter((p): p is WorkspaceProfile => p !== null);
    const valid = allValid.filter((p) => ['personal', 'household'].includes(p.profile_type));
    const workspaceTabs = allValid.map(workspaceTab);

    setProfiles(valid);

    if (valid.length === 0) {
      setActiveProfile(null);
      setOpenProfiles([]);
      setAvailableProfiles(workspaceTabs);
      setActiveOpenProfileId(null);
      setLoading(false);
      return;
    }

    const { data: childRows } = await supabase
      .from('child_profiles')
      .select('id, child_name, first_name, display_name, avatar_url')
      .in('parent_profile_id', valid.map((profile) => profile.id))
      .eq('is_active', true)
      .order('created_at', { ascending: true });
    const childTabs = ((childRows ?? []) as {
      id: string;
      child_name: string;
      first_name: string | null;
      display_name: string | null;
      avatar_url: string | null;
    }[]).map((child): OpenProfile => ({
      id: child.id,
      kind: 'child',
      label: child.display_name ?? child.first_name ?? child.child_name,
      avatarUrl: child.avatar_url,
      childId: child.id,
    }));
    setAvailableProfiles([...workspaceTabs, ...childTabs]);

    const savedId = await AsyncStorage.getItem(ACTIVE_KEY).catch(() => null);
    const saved = valid.find((p) => p.id === savedId);
    const household = valid.find((p) => p.profile_type === 'household');
    const owner = valid.find((p) => p.role === 'owner');
    const coOwner = valid.find((p) => p.role === 'co_owner');
    const selected = saved ?? household ?? owner ?? coOwner ?? valid[0];
    setActiveProfile(selected);
    setOpenProfiles((current) => current.length > 0 ? current : [workspaceTab(selected)]);
    setActiveOpenProfileId((current) => current ?? selected.id);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  const switchProfile = useCallback(async (profile: WorkspaceProfile) => {
    setActiveProfile(profile);
    setOpenProfiles((current) => {
      const tab = workspaceTab(profile);
      const existing = current.some((item) => item.id === profile.id);
      return existing ? current.map((item) => item.id === profile.id ? tab : item) : [...current, tab];
    });
    setActiveOpenProfileId(profile.id);
    await AsyncStorage.setItem(ACTIVE_KEY, profile.id).catch(() => {});
  }, []);

  const openProfile = useCallback((profile: OpenProfile) => {
    setOpenProfiles((current) => {
      const existing = current.some((item) => item.id === profile.id);
      return existing ? current.map((item) => item.id === profile.id ? profile : item) : [...current, profile];
    });
    setActiveOpenProfileId(profile.id);
    if (profile.workspaceProfile) {
      setActiveProfile(profile.workspaceProfile);
    }
  }, []);

  const enterChildView = useCallback((profile: OpenProfile) => {
    setOpenProfiles((current) => {
      const existing = current.some((item) => item.id === profile.id);
      return existing ? current.map((item) => item.id === profile.id ? profile : item) : [...current, profile];
    });
    setActiveOpenProfileId(profile.id);
    setChildViewOf(profile);
  }, []);

  const exitChildView = useCallback(() => {
    setChildViewOf(null);
  }, []);

  const closeProfile = useCallback((id: string) => {
    setOpenProfiles((current) => current.filter((profile) => profile.id !== id));
    setActiveOpenProfileId((current) => current === id ? null : current);
  }, []);

  const setActiveOpenProfile = useCallback((id: string) => {
    setActiveOpenProfileId(id);
  }, []);

  return (
    <ProfileContext.Provider
      value={{ profiles, activeProfile, openProfiles, availableProfiles, activeOpenProfileId, childViewOf, loading, refreshProfiles: loadProfiles, switchProfile, openProfile, closeProfile, setActiveOpenProfile, enterChildView, exitChildView }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export const useProfile = () => useContext(ProfileContext);
