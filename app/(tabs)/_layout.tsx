import { Tabs, router, useGlobalSearchParams } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { COLORS } from '@/lib/theme';
import {
  LayoutDashboard,
  CircleDollarSign,
  Banknote,
  Users,
  ReceiptText,
} from 'lucide-react-native';
import { useProfile } from '@/context/ProfileContext';
import { useAppNavigation } from '@/context/AppNavigationContext';

import type { ReactNode } from 'react';

type FavoriteRouteName = 'index' | 'networth' | 'kids' | 'profiles';

function ShortcutTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const { tab } = useGlobalSearchParams<{ tab?: string }>();
  const { activeProfile } = useProfile();
  const { bottomNavVisible } = useAppNavigation();
  const currentRoute = state.routes[state.index];
  const spendingFocused = currentRoute?.name === 'banking' && (!tab || tab === 'spending');
  const transactionsFocused = currentRoute?.name === 'banking' && tab === 'transactions';
  const profileName = activeProfile?.display_name ?? 'Your Profile';
  const initials = profileName.trim().split(' ').map((part) => part.charAt(0)).join('').slice(0, 2).toUpperCase();
  const barStyle = useAnimatedStyle(() => ({
    opacity: withTiming(bottomNavVisible ? 1 : 0, { duration: 180 }),
    transform: [{ translateY: withTiming(bottomNavVisible ? 0 : 90, { duration: 220 }) }],
  }), [bottomNavVisible]);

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
        style={[styles.tabItem, isFocused && styles.tabItemActive]}
        onPress={handlePress}
        accessibilityRole="tab"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
        activeOpacity={0.75}
      >
        <View style={styles.tabIconStack}>
          {routeName === 'profiles' ? (
            <View style={[styles.profileIcon, isFocused && styles.profileIconActive]}>
              <Text style={styles.profileIconText}>{initials}</Text>
            </View>
          ) : (
            <View style={styles.iconWrap}>{icon}</View>
          )}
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
        style={[styles.tabItem, isFocused && styles.tabItemActive]}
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
      pointerEvents={bottomNavVisible ? 'auto' : 'none'}
      style={[styles.tabBar, { bottom: Math.max(insets.bottom, 10) }, barStyle]}
    >
      <View style={styles.tabContent}>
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
        {renderRouteShortcut('profiles')}
      </View>
    </Animated.View>
  );
}

export default function TabsLayout() {
  return (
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
      <Tabs.Screen name="budgeting" options={{ href: null }} />

      <Tabs.Screen name="planning" options={{ href: null }} />
      <Tabs.Screen name="calendar" options={{ href: null }} />
      <Tabs.Screen name="credit-score" options={{ href: null }} />
      <Tabs.Screen name="investments" options={{ href: null }} />
      <Tabs.Screen name="estate-planning" options={{ href: null }} />
      <Tabs.Screen name="integrations" options={{ href: null }} />
      <Tabs.Screen name="password-vault" options={{ href: null }} />
      <Tabs.Screen name="affiliate" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    left: 14,
    right: 14,
    height: 66,
    borderRadius: 34,
    paddingHorizontal: 7,
    paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.97)',
    shadowColor: '#162235',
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
    gap: 2,
  },
  tabItem: {
    flex: 1,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 27,
    paddingHorizontal: 3,
  },
  tabItemActive: {
    backgroundColor: '#d7e9fb',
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
