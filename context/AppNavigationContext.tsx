import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { router, usePathname } from 'expo-router';
import type { Href } from 'expo-router';
import { useAuth } from '@/context/AuthContext';

interface AppNavigationContextValue {
  canGoBack: boolean;
  canGoForward: boolean;
  refreshVersion: number;
  goBack: () => void;
  goForward: () => void;
  refresh: () => void;
}

const AppNavigationContext = createContext<AppNavigationContextValue>({
  canGoBack: false,
  canGoForward: false,
  refreshVersion: 0,
  goBack: () => {},
  goForward: () => {},
  refresh: () => {},
});

function isHouseholdPath(pathname: string): boolean {
  return !pathname.startsWith('/(auth)') && !pathname.startsWith('/(child)');
}

export function AppNavigationProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const pathname = usePathname();
  const historyRef = useRef<string[]>([]);
  const indexRef = useRef(-1);
  const pendingIndexRef = useRef<number | null>(null);
  const sessionRef = useRef<string | null>(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    const sessionId = session?.user.id ?? null;
    if (sessionRef.current === sessionId) return;
    sessionRef.current = sessionId;
    historyRef.current = [];
    indexRef.current = -1;
    pendingIndexRef.current = null;
    setHistoryVersion((value) => value + 1);
  }, [session?.user.id]);

  useEffect(() => {
    if (!session || !isHouseholdPath(pathname)) return;
    const currentPath = historyRef.current[indexRef.current];
    if (currentPath === pathname) return;

    if (pendingIndexRef.current !== null) {
      indexRef.current = pendingIndexRef.current;
      pendingIndexRef.current = null;
      setHistoryVersion((value) => value + 1);
      return;
    }

    const nextHistory = historyRef.current.slice(0, indexRef.current + 1);
    nextHistory.push(pathname);
    historyRef.current = nextHistory;
    indexRef.current = nextHistory.length - 1;
    setHistoryVersion((value) => value + 1);
  }, [pathname, session]);

  const goToHistory = useCallback((nextIndex: number): void => {
    const target = historyRef.current[nextIndex];
    if (!target) return;
    pendingIndexRef.current = nextIndex;
    indexRef.current = nextIndex;
    setHistoryVersion((value) => value + 1);
    router.navigate(target as Href);
  }, []);

  const goBack = useCallback((): void => {
    if (indexRef.current > 0) goToHistory(indexRef.current - 1);
  }, [goToHistory]);

  const goForward = useCallback((): void => {
    if (indexRef.current < historyRef.current.length - 1) goToHistory(indexRef.current + 1);
  }, [goToHistory]);

  const refresh = useCallback((): void => {
    setRefreshVersion((value) => value + 1);
  }, []);

  const value = useMemo(
    () => ({
      canGoBack: indexRef.current > 0,
      canGoForward: indexRef.current >= 0 && indexRef.current < historyRef.current.length - 1,
      refreshVersion,
      goBack,
      goForward,
      refresh,
    }),
    [goBack, goForward, historyVersion, refresh, refreshVersion]
  );

  return <AppNavigationContext.Provider value={value}>{children}</AppNavigationContext.Provider>;
}

export function useAppNavigation(): AppNavigationContextValue {
  return useContext(AppNavigationContext);
}
