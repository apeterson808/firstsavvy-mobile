import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { router, usePathname } from 'expo-router';
import type { Href } from 'expo-router';
import { useAuth } from '@/context/AuthContext';

interface AppNavigationContextValue {
  canGoBack: boolean;
  canGoForward: boolean;
  refreshVersion: number;
  bottomNavVisible: boolean;
  headerVisible: boolean;
  bottomNavSuppress: boolean;
  setBottomNavSuppress: (value: boolean) => void;
  reportScroll: (offsetY: number) => void;
  goBack: () => void;
  goForward: () => void;
  refresh: () => void;
}

const AppNavigationContext = createContext<AppNavigationContextValue>({
  canGoBack: false,
  canGoForward: false,
  refreshVersion: 0,
  bottomNavVisible: true,
  headerVisible: true,
  bottomNavSuppress: false,
  setBottomNavSuppress: () => {},
  reportScroll: () => {},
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
  const [bottomNavVisible, setBottomNavVisible] = useState(true);
  const [bottomNavSuppress, setBottomNavSuppress] = useState(false);
  const headerVisible = bottomNavVisible;
  const lastScrollOffsetRef = useRef(0);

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
    lastScrollOffsetRef.current = 0;
    setBottomNavVisible(true);
    setBottomNavSuppress(false);
  }, [pathname]);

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

  const reportScroll = useCallback((offsetY: number): void => {
    const previousOffset = lastScrollOffsetRef.current;
    lastScrollOffsetRef.current = Math.max(offsetY, 0);
    if (offsetY <= 2) {
      setBottomNavVisible(true);
      return;
    }
    if (offsetY - previousOffset > 1) setBottomNavVisible(false);
    if (previousOffset - offsetY > 1) setBottomNavVisible(true);
  }, []);

  const value = useMemo(
    () => ({
      canGoBack: indexRef.current > 0,
      canGoForward: indexRef.current >= 0 && indexRef.current < historyRef.current.length - 1,
      refreshVersion,
      bottomNavVisible,
      headerVisible,
      bottomNavSuppress,
      setBottomNavSuppress,
      reportScroll,
      goBack,
      goForward,
      refresh,
    }),
    [bottomNavSuppress, bottomNavVisible, goBack, goForward, headerVisible, historyVersion, refresh, refreshVersion, reportScroll]
  );

  return <AppNavigationContext.Provider value={value}>{children}</AppNavigationContext.Provider>;
}

export function useAppNavigation(): AppNavigationContextValue {
  return useContext(AppNavigationContext);
}
