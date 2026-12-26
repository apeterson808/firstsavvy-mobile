import { Tabs, router, useGlobalSearchParams, usePathname } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { COLORS } from '@/lib/theme';
import {
  LayoutDashboard,
  CircleDollarSign,
  Banknote,
  Users,
  ReceiptText,
  ClipboardList,
  Gift,
  Activity,
} from 'lucide-react-native';
import { useProfile } from '@/context/ProfileContext';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { ChildViewOverlay } from '@/components/profiles/ChildViewOverlay';

import type { ReactNode } from 'react';

type FavoriteRouteName = 'index' | 'networth' | 'kids' | 'budgeting';

function ShortcutTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const { tab, kind, id, section } = useGlobalSearchParams<{ tab?: string; kind?: string; id?: string; section?: string }>();
  const pathname = usePathname();
  const { activeProfile } = useProfile();
  const { bottomNavVisible, bottomNavSuppress } = useAppNavigation();
  const currentRoute = state.routes[state.index];
  // The child detail screen is nested inside the kids stack, so the tab route is still named "kids".
  const childDetailFocused = pathname.includes('/kids/') && kind === 'child' && Boolean(id);
  const childSection = section ?? 'tasks';
  const spendingFocused = currentRoute?.name === 'banking' && (!tab || tab === 'spending');
  const transactionsFocused = currentRoute?.name === 'banking' && tab === 'transactions';
  const activeIndex = currentRoute?.name === 'index'
    ? 0
    : spendingFocused
      ? 1
      : transactionsFocused
        ? 2
        : currentRoute?.name === 'networth'
          ? 3
          : currentRoute?.name === 'kids'
            ? 4
            : currentRoute?.name === 'budgeting'
              ? 5
              : 0;
  const [tabContentWidth, setTabContentWidth] = useState(0);
  const selectionX = useSharedValue(0);
  useEffect(() => {
    if (tabContentWidth <= 0) return;
    selectionX.value = withTiming(activeIndex * (tabContentWidth / 6), { duration: 240 });
  }, [activeIndex, selectionX, tabContentWidth]);

  const barStyle = useAnimatedStyle(() => ({
    opacity: withTiming(bottomNavVisible && !bottomNavSuppress ? 1 : 0, { duration: 180 }),
    transform: [{ translateY: withTiming(bottomNavVisible && !bottomNavSuppress ? 0 : 90, { duration: 220 }) }],
  }), [bottomNavVisible, bottomNavSuppress]);
  const selectionStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: selectionX.value }],
  }));

  function renderRouteShortcut(routeName: FavoriteRouteName): ReactNode {
    const route = state.routes.find((candidate) => candidate.name === routeName);
    if (!route) return null;

    const routeKey = route.key;
    const { options } = descriptors[routeKey];
    const routeIndex = state.routes.indexOf(route);
    const isFocused = state.index === routeIndex && !spendingFocused && !transactionsFocused;
    const color = isFocused ? COLORS.blue : COLORS.muted;
    const label = options.title ?? route.name;
    const icon = options.tabBarIcon?.({ focused: isFocused, color, size: 23 });

    function handlePress(): void {
      const event = emitter.emit({
        type: 'tabPress',
        target: routeKey,
        canPreventDefault: true,
      });

      if (!isFocused && !event.defaultPrevented) {
        navigateToTab(routeKey);
      }
    }

    return (
      <TouchableOpacity
        key={route.key}
        style={styles.tabItem}
        onPress={handlePress}
        accessibilityRole="tab"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
        activeOpacity={0.75}
      >
        <View style={styles.tabIconStack}>
          <View style={styles.iconWrap}>{icon}</View>
          <Text style={[styles.tabLabel, { color }]} numberOfLines={1}>{label}</Text>
        </View>
      </TouchableOpacity>
    );
  }

  function renderChildSectionTab(label: string, icon: ReactNode, sectionKey: string): ReactNode {
    const active = childSection === sectionKey;
    const color = active ? COLORS.blue : COLORS.muted;
    return (
      <TouchableOpacity
        key={label}
        style={styles.tabItem}
        onPress={() => router.setParams({ section: sectionKey })}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={label}
        activeOpacity={0.75}
      >
        <View style={styles.tabIconStack}>
          <View style={styles.iconWrap}>{icon}</View>
          <Text style={[styles.tabLabel, { color }]} numberOfLines={1}>{label}</Text>
        </View>
      </TouchableOpacity>
    );
  }

  function renderLinkShortcut(label: string, href: string, isFocused: boolean, icon: ReactNode): ReactNode {
    const color = isFocused ? COLORS.blue : COLORS.muted;
    return (
      <TouchableOpacity
        key={label}
        style={styles.tabItem}
        onPress={() => router.navigate(href as never)}
        accessibilityRole="tab"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={label}
        activeOpacity={0.75}
      >
        <View style={styles.tabIconStack}>
          <View style={styles.iconWrap}>{icon}</View>
          <Text style={[styles.tabLabel, { color }]} numberOfLines={1}>{label}</Text>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <Animated.View
      pointerEvents={bottomNavVisible && !bottomNavSuppress ? 'auto' : 'none'}
      style={[styles.tabBar, { bottom: Math.max(insets.bottom, 10) }, barStyle]}
    >
      <View style={styles.tabContent} onLayout={(event) => setTabContentWidth(event.nativeEvent.layout.width)}>
        {tabContentWidth > 0 && !childDetailFocused && (
          <Animated.View
            pointerEvents="none"
            style={[styles.selectionIndicator, { width: tabContentWidth / 6 }, selectionStyle]}
          />
        )}
        {childDetailFocused ? (
          <>
            {renderChildSectionTab('Tasks', <ClipboardList color={childSection === 'tasks' ? COLORS.blue : COLORS.muted} size={19} />, 'tasks')}
            {renderChildSectionTab('Rewards', <Gift color={childSection === 'rewards' ? COLORS.blue : COLORS.muted} size={19} />, 'rewards')}
            {renderChildSectionTab('Activity', <Activity color={childSection === 'activity' ? COLORS.blue : COLORS.muted} size={19} />, 'activity')}
          </>
        ) : (
          <>
            {renderRouteShortcut('index')}
            {renderLinkShortcut(
              'Spending',
              '/(tabs)/banking?tab=spending',
              spendingFocused,
              <CircleDollarSign color={spendingFocused ? COLORS.blue : COLORS.muted} size={19} />
            )}
            {renderLinkShortcut(
              'Transactions',
              '/(tabs)/banking?tab=transactions',
              transactionsFocused,
              <ReceiptText color={transactionsFocused ? COLORS.blue : COLORS.muted} size={19} />
            )}
            {renderRouteShortcut('networth')}
            {renderRouteShortcut('kids')}
            {renderRouteShortcut('budgeting')}
          </>
        )}
      </View>
    </Animated.View>
  );
}

export default function TabsLayout() {
  const { childViewOf, exitChildView } = useProfile();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root}>
      <Tabs
        tabBar={(props) => <ShortcutTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: COLORS.blue,
          tabBarInactiveTintColor: COLORS.muted,
        }}
      >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size - 2} />,
        }}
      />
      <Tabs.Screen
        name="banking"
        options={{
          title: 'Banking',
          tabBarIcon: ({ color, size }) => <CircleDollarSign color={color} size={size - 2} />,
        }}
      />
      <Tabs.Screen
        name="networth"
        options={{
          title: 'Net Worth',
          tabBarIcon: ({ color, size }) => <Banknote color={color} size={size - 2} />,
        }}
      />
      <Tabs.Screen
        name="kids"
        options={{
          title: 'Contacts',
          tabBarIcon: ({ color, size }) => <Users color={color} size={size - 2} />,
          href: '/kids',
        }}
      />
      <Tabs.Screen
        name="profiles"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <Users color={color} size={size - 2} />,
          href: '/profiles',
        }}
      />
      <Tabs.Screen
        name="budgeting"
        options={{
          href: null,
          tabBarIcon: ({ color, size }) => <ClipboardList color={color} size={size - 2} />,
        }}
      />

      <Tabs.Screen name="user-settings" options={{ href: null }} />

      <Tabs.Screen name="planning" options={{ href: null }} />
      <Tabs.Screen name="calendar" options={{ href: null }} />
      <Tabs.Screen name="credit-score" options={{ href: null }} />
      <Tabs.Screen name="investments" options={{ href: null }} />
      <Tabs.Screen name="estate-planning" options={{ href: null }} />
      <Tabs.Screen name="integrations" options={{ href: null }} />
      <Tabs.Screen name="password-vault" options={{ href: null }} />
      <Tabs.Screen name="affiliate" options={{ href: null }} />
      </Tabs>
      <BlurView intensity={35} tint="light" style={styles.statusScrim} pointerEvents="none">
        <View style={{ height: Math.max(insets.top, 10) }} />
      </BlurView>
      {childViewOf && (
        <ChildViewOverlay
          childId={childViewOf.childId ?? childViewOf.id}
          onExit={exitChildView}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  statusScrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 40,
    elevation: 40,
    backgroundColor: 'rgba(247,249,252,0.28)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.22)',
  },
  tabBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    height: 68,
    borderRadius: 22,
    paddingHorizontal: 7,
    paddingVertical: 6,
    backgroundColor: 'rgba(255,255,255,0.97)',
    shadowColor: COLORS.blueDark,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
    zIndex: 20,
  },
  tabContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 0,
    position: 'relative',
  },
  selectionIndicator: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: 52,
    borderRadius: 16,
    backgroundColor: COLORS.blueSoft,
  },
  tabItem: {
    flex: 1,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    paddingHorizontal: 3,
    zIndex: 1,
  },
  tabIconStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    height: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    marginTop: 1,
    maxWidth: 62,
    fontFamily: 'Inter-Medium',
    fontSize: 8,
    lineHeight: 10,
    textAlign: 'center',
  },
  profileIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.blueDark,
    borderWidth: 2,
    borderColor: COLORS.white,
  },
  profileIconActive: {
    borderColor: COLORS.blue,
  },
  profileIconText: {
    fontFamily: 'Nunito-Bold',
    fontSize: 10,
    color: COLORS.white,
  },
});
