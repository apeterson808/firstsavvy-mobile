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

interface ProfileContextType {
  profiles: WorkspaceProfile[];
  activeProfile: WorkspaceProfile | null;
  loading: boolean;
  refreshProfiles: () => Promise<void>;
  switchProfile: (profile: WorkspaceProfile) => Promise<void>;
}

const ProfileContext = createContext<ProfileContextType>({
  profiles: [],
  activeProfile: null,
  loading: true,
  refreshProfiles: async () => {},
  switchProfile: async () => {},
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

export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [profiles, setProfiles] = useState<WorkspaceProfile[]>([]);
  const [activeProfile, setActiveProfile] = useState<WorkspaceProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfiles = useCallback(async () => {
    if (!user) {
      setProfiles([]);
      setActiveProfile(null);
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
    const valid: WorkspaceProfile[] = rows
      .map((m) => {
        const p = flattenProfile(m.profile);
        if (!p || p.is_deleted) return null;
        if (!['personal', 'household'].includes(p.profile_type)) return null;
        return {
          id: p.id,
          display_name: p.display_name,
          profile_type: p.profile_type,
          household_name: p.household_name,
          role: m.role,
        };
      })
      .filter((p): p is WorkspaceProfile => p !== null);

    setProfiles(valid);

    if (valid.length === 0) {
      setActiveProfile(null);
      setLoading(false);
      return;
    }

    const savedId = await AsyncStorage.getItem(ACTIVE_KEY).catch(() => null);
    const saved = valid.find((p) => p.id === savedId);
    const owner = valid.find((p) => p.role === 'owner');
    const coOwner = valid.find((p) => p.role === 'co_owner');
    setActiveProfile(saved ?? owner ?? coOwner ?? valid[0]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  const switchProfile = useCallback(async (profile: WorkspaceProfile) => {
    setActiveProfile(profile);
    await AsyncStorage.setItem(ACTIVE_KEY, profile.id).catch(() => {});
  }, []);

  return (
    <ProfileContext.Provider
      value={{ profiles, activeProfile, loading, refreshProfiles: loadProfiles, switchProfile }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export const useProfile = () => useContext(ProfileContext);
