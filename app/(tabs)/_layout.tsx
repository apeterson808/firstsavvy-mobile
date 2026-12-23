import { Tabs, router, useGlobalSearchParams } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS } from '@/lib/theme';
import {
  LayoutDashboard,
  CircleDollarSign,
  Banknote,
  Users,
  ReceiptText,
} from 'lucide-react-native';

type FavoriteRouteName = 'index' | 'banking' | 'networth' | 'kids';

const FAVORITE_ROUTE_NAMES: FavoriteRouteName[] = ['index', 'banking', 'networth', 'kids'];

function ShortcutTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const { tab } = useGlobalSearchParams<{ tab?: string }>();
  const currentRoute = state.routes[state.index];
  const visibleRoutes = state.routes.filter((route) =>
    FAVORITE_ROUTE_NAMES.includes(route.name as FavoriteRouteName)
  );
  const transactionsFocused = currentRoute?.name === 'banking' && tab === 'transactions';

  return (
    <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={styles.tabContent}>
        {visibleRoutes.map((route) => {
          const { options } = descriptors[route.key];
          const routeIndex = state.routes.indexOf(route);
          const isFocused = state.index === routeIndex && !transactionsFocused;
          const color = isFocused ? COLORS.blue : COLORS.muted;
          const label = options.title ?? route.name;
          const icon = options.tabBarIcon?.({ focused: isFocused, color, size: 21 });

          function handlePress(): void {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigateToTab(route.key);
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
              <View style={styles.iconWrap}>{icon}</View>
              <Text style={[styles.tabLabel, { color }]} numberOfLines={1}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          style={[styles.tabItem, transactionsFocused && styles.tabItemActive]}
          onPress={() => router.navigate('/(tabs)/banking?tab=transactions')}
          accessibilityRole="tab"
          accessibilityState={{ selected: transactionsFocused }}
          accessibilityLabel="Transactions"
          activeOpacity={0.75}
        >
          <View style={styles.iconWrap}>
            <ReceiptText color={transactionsFocused ? COLORS.blue : COLORS.muted} size={19} />
          </View>
          <Text style={[styles.tabLabel, { color: transactionsFocused ? COLORS.blue : COLORS.muted }]}>
            Transactions
          </Text>
        </TouchableOpacity>
      </View>
    </View>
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
      <Tabs.Screen name="budgeting" options={{ href: null }} />
      <Tabs.Screen name="profiles" options={{ href: null }} />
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
    backgroundColor: COLORS.white,
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    paddingTop: 5,
  },
  tabContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 2,
  },
  tabItem: {
    flex: 1,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    paddingHorizontal: 4,
  },
  tabItemActive: {
    backgroundColor: COLORS.primarySoft,
  },
  iconWrap: {
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    marginTop: 2,
    fontFamily: 'Inter-Medium',
    fontSize: 10,
    lineHeight: 13,
    textAlign: 'center',
  },
});
