import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import {
  LayoutDashboard,
  CircleDollarSign,
  ClipboardList,
  PiggyBank,
  Calendar,
  CreditCard,
  Banknote,
  TrendingUp,
  Users,
  ScrollText,
  Cable,
  Lock,
  SlidersHorizontal,
  Share2,
  ChevronDown,
  X,
} from 'lucide-react-native';
import { COLORS } from '@/lib/theme';

interface MenuItem {
  name: string;
  icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  href: string;
  availableForChildProfile?: boolean;
  subItems?: { label: string; href: string; match: (path: string) => boolean }[];
}

const MENU_ITEMS: MenuItem[] = [
  { name: 'Dashboard', icon: LayoutDashboard, href: '/(tabs)' },
  {
    name: 'Banking',
    icon: CircleDollarSign,
    href: '/(tabs)/banking',
    subItems: [
      { label: 'Spending', href: '/(tabs)/banking?tab=spending', match: (p) => p.includes('/banking') },
      { label: 'Transactions', href: '/(tabs)/banking?tab=transactions', match: (p) => p.includes('/banking') },
      { label: 'Accounts', href: '/(tabs)/banking?tab=accounts', match: (p) => p.includes('/banking') },
      { label: 'Rules', href: '/(tabs)/banking?tab=rules', match: (p) => p.includes('/banking') },
    ],
  },
  { name: 'Budgeting', icon: ClipboardList, href: '/(tabs)/budgeting' },
  { name: 'Planning & Saving', icon: PiggyBank, href: '/(tabs)/planning' },
  { name: 'Calendar', icon: Calendar, href: '/(tabs)/calendar' },
  { name: 'Credit Score', icon: CreditCard, href: '/(tabs)/credit-score' },
  { name: 'Net Worth', icon: Banknote, href: '/(tabs)/networth' },
  { name: 'Investments', icon: TrendingUp, href: '/(tabs)/investments' },
  { name: 'Contacts', icon: Users, href: '/(tabs)/kids' },
  { name: 'Estate Planning', icon: ScrollText, href: '/(tabs)/estate-planning' },
  { name: 'Integrations', icon: Cable, href: '/(tabs)/integrations' },
  { name: 'Password Vault', icon: Lock, href: '/(tabs)/password-vault' },
  { name: 'Affiliate', icon: Share2, href: '/(tabs)/affiliate' },
  { name: 'Profile Settings', icon: SlidersHorizontal, href: '/(tabs)/profiles' },
];

function isActive(item: MenuItem, pathname: string): boolean {
  if (item.subItems) return item.subItems.some((sub) => sub.match(pathname));
  if (item.name === 'Dashboard') return pathname === '/(tabs)' || pathname === '/' || pathname === '/(tabs)/index';
  return pathname.startsWith(item.href.split('?')[0]);
}

const PANEL_WIDTH = 264;

export function SideMenu({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState<string | null>(null);
  const slide = useRef(new Animated.Value(-PANEL_WIDTH)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const [rendered, setRendered] = useState(visible);

  useEffect(() => {
    if (visible) {
      setRendered(true);
      Animated.parallel([
        Animated.timing(slide, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 240,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slide, {
          toValue: -PANEL_WIDTH,
          duration: 200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => setRendered(false));
    }
  }, [visible, slide, backdropOpacity]);

  const activeItem = useMemo(
    () => MENU_ITEMS.find((item) => isActive(item, pathname)) ?? null,
    [pathname]
  );

  useEffect(() => {
    if (visible && activeItem?.subItems) {
      setExpanded(activeItem.name);
    }
  }, [visible, activeItem]);

  function go(item: MenuItem): void {
    onClose();
    router.navigate(item.href as never);
  }

  function goSub(href: string): void {
    onClose();
    router.navigate(href as never);
  }

  return (
    <Modal visible={rendered} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop} pointerEvents="box-none">
        <Animated.View style={[styles.backdropTouchWrap, { opacity: backdropOpacity }]}>
          <Pressable style={styles.backdropTouch} onPress={onClose} accessibilityLabel="Close menu" />
        </Animated.View>
        <Animated.View style={[styles.panel, { transform: [{ translateX: slide }] }]}>
          <View style={styles.brandRow}>
            <View style={styles.brandText}>
              <Text style={styles.brandTop}>FIRST</Text>
              <Text style={styles.brandBottom}>SAVVY</Text>
            </View>
            <TouchableOpacity style={styles.closeButton} onPress={onClose} hitSlop={6} accessibilityRole="button" accessibilityLabel="Close menu">
              <X size={20} color={COLORS.lightMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.nav}>
            {MENU_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item, pathname);
              const isOpen = expanded === item.name;
              return (
                <View key={item.name}>
                  {item.subItems ? (
                    <TouchableOpacity
                      style={[styles.row, active && styles.rowActive]}
                      onPress={() => setExpanded(isOpen ? null : item.name)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={isOpen ? `Collapse ${item.name}` : `Expand ${item.name}`}
                    >
                      <Icon size={17} color={active ? COLORS.white : COLORS.sidebarMuted} strokeWidth={1.8} />
                      <Text style={[styles.rowLabel, active && styles.rowLabelActive]} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <ChevronDown
                        size={15}
                        color={active ? COLORS.white : COLORS.sidebarMuted}
                        style={{ transform: [{ rotate: isOpen ? '0deg' : '-90deg' }] }}
                      />
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={[styles.row, active && styles.rowActive]}
                      onPress={() => go(item)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={item.name}
                    >
                      <Icon size={17} color={active ? COLORS.white : COLORS.sidebarMuted} strokeWidth={1.8} />
                      <Text style={[styles.rowLabel, active && styles.rowLabelActive]} numberOfLines={1}>
                        {item.name}
                      </Text>
                    </TouchableOpacity>
                  )}
                  {item.subItems && isOpen && (
                    <View style={styles.subList}>
                      {item.subItems.map((sub) => (
                        <TouchableOpacity
                          key={sub.label}
                          style={styles.subRow}
                          onPress={() => goSub(sub.href)}
                          activeOpacity={0.7}
                          accessibilityRole="button"
                          accessibilityLabel={`${item.name} ${sub.label}`}
                        >
                          <Text style={styles.subLabel} numberOfLines={1}>{sub.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, flexDirection: 'row', backgroundColor: 'transparent' },
  backdropTouchWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.45)' },
  backdropTouch: { flex: 1 },
  panel: {
    width: PANEL_WIDTH,
    height: '100%',
    backgroundColor: COLORS.sidebar,
    paddingTop: 18,
    paddingBottom: 24,
    paddingHorizontal: 12,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 4, height: 0 },
    elevation: 12,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6, marginBottom: 18 },
  brandText: { flexDirection: 'column' },
  brandTop: { fontFamily: 'Inter-Light', fontSize: 10, letterSpacing: 2, color: COLORS.sidebarMuted },
  brandBottom: { fontFamily: 'Nunito-ExtraBold', fontSize: 24, lineHeight: 28, letterSpacing: 0.5, color: COLORS.white },
  closeButton: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  nav: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 8, marginBottom: 2, paddingVertical: 9, paddingHorizontal: 8 },
  rowActive: { backgroundColor: COLORS.sidebarActive },
  rowLabel: { fontFamily: 'Inter-Medium', fontSize: 13.5, color: COLORS.sidebarMuted, flex: 1 },
  rowLabelActive: { color: COLORS.white, fontFamily: 'Inter-SemiBold' },
  subList: { paddingLeft: 34, paddingBottom: 4 },
  subRow: { paddingVertical: 7, paddingHorizontal: 10, borderRadius: 6 },
  subLabel: { fontFamily: 'Inter-Regular', fontSize: 12.5, color: COLORS.sidebarMuted },
});
