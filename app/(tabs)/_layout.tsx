import { useState } from 'react';
import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS } from '@/lib/theme';
import {
  LayoutDashboard,
  CircleDollarSign,
  Banknote,
  Users,
  LayoutGrid,
} from 'lucide-react-native';
import { SideMenu } from '@/components/shell/SideMenu';

function ShortcutTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
  onOpenMenu,
}: BottomTabBarProps & { onOpenMenu: () => void }) {
  return (
    <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabContent}
      >
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const isFocused = state.index === index;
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
          style={styles.tabItem}
          onPress={onOpenMenu}
          accessibilityRole="button"
          accessibilityLabel="All pages menu"
          activeOpacity={0.75}
        >
          <View style={styles.iconWrap}>
            <LayoutGrid color={COLORS.muted} size={19} />
          </View>
          <Text style={[styles.tabLabel, { color: COLORS.muted }]}>More</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

export default function TabsLayout() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <Tabs
        tabBar={(props) => <ShortcutTabBar {...props} onOpenMenu={() => setMenuOpen(true)} />}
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
      <SideMenu visible={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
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
    minWidth: '100%',
    paddingHorizontal: 10,
    gap: 2,
  },
  tabItem: {
    width: 72,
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
