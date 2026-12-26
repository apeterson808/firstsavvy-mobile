import { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Animated,
  Alert,
  Modal,
  Pressable,
  Linking,
  TextInput,
  PanResponder,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowLeft,
  Bell,
  Star,
  CircleCheck,
  CircleX,
  Pencil,
  Trash2,
  Plus,
  MoreVertical,
  Music,
  Bed,
  Zap,
  Utensils,
  BookOpen,
  Dumbbell,
  Bike,
  ShoppingCart,
  Dog,
  Brush,
  Heart,
  Leaf,
  Sun,
  Moon,
  Smile,
  Gamepad2,
  Bath,
  Gift,
  Lock,
  Mail,
  Phone,
  MapPin,
  Globe,
  Building2,
  Tag,
  FileText,
  ExternalLink,
  Check,
  Apple,
  Baby,
  Backpack,
  BicepsFlexed,
  Bird,
  Bone,
  Book,
  BrainCircuit,
  Bus,
  Calculator,
  Camera,
  Car,
  Cat,
  ChefHat,
  CircleDollarSign,
  Clipboard,
  Clock,
  Cloud,
  Coffee,
  Coins,
  Cookie,
  CookingPot,
  Crosshair,
  Crown,
  Drama,
  Droplets,
  Egg,
  Flame,
  Flower2,
  Glasses,
  GraduationCap,
  Headphones,
  Home,
  IceCreamCone,
  Laptop,
  Layers,
  Lightbulb,
  List,
  Medal,
  Mic,
  Mountain,
  Paintbrush,
  Palette,
  PawPrint,
  Pencil as PencilIcon,
  PersonStanding,
  Piano,
  Pizza,
  Plane,
  Puzzle,
  Rainbow,
  Rocket,
  School,
  Scissors,
  Shirt,
  Shrub,
  Snowflake,
  Soup,
  Sparkles,
  Sprout,
  Swords,
  Target,
  TestTube,
  Toilet,
  TreePine,
  Trophy,
  Tv,
  Umbrella,
  Volleyball,
  Waves,
  Wind,
  Wrench,
  ChevronDown,
  type LucideProps,
} from 'lucide-react-native';
import type { FC } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { COLORS } from '@/lib/theme';
import { useProfile } from '@/context/ProfileContext';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ProfileSwitcher from '@/components/profiles/ProfileSwitcher';
import { ProfileSideMenu, type ProfileSection } from '@/components/profiles/ProfileSideMenu';
import { Menu } from 'lucide-react-native';

// ─── Types ───────────────────────────────────────────────────────────────────

interface ChildProfile {
  id: string;
  child_name: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  date_of_birth: string | null;
  stars_balance: number;
  cash_balance: number;
  current_permission_level: number;
  avatar_url: string | null;
  family_role: string | null;
}

interface Task {
  id: string;
  title: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  star_reward: number | null;
  reset_mode: string;
}

interface Completion {
  id: string;
  task_id: string;
  status: string;
  stars_earned: number;
  note: string | null;
  created_at: string;
}

interface Reward {
  id: string;
  title: string;
  description: string | null;
  star_cost: number | null;
  icon: string | null;
  color: string | null;
  status: string | null;
  image_url: string | null;
}

interface PermissionLevel {
  level_number: number;
  level_name: string;
}

interface Contact {
  id: string;
  name: string;
  type: string;
  group_name: string | null;
  email: string | null;
  phone: string | null;
  color: string | null;
  status: string;
  notes: string | null;
  address: string | null;
  company_name: string | null;
  website: string | null;
  tags: string[] | null;
}

// ─── Icon/Color picker ───────────────────────────────────────────────────────

const ICON_LABELS: Record<string, string> = {
  Utensils: 'Utensils', Zap: 'Zap', Music: 'Music', Bed: 'Bed',
  BookOpen: 'Book', Dumbbell: 'Dumbbell', Bike: 'Bike',
  ShoppingCart: 'Shopping', Dog: 'Dog', Brush: 'Brush', Heart: 'Heart',
  Leaf: 'Leaf', Sun: 'Sun', Moon: 'Moon', Smile: 'Smile',
  Gamepad2: 'Gaming', Bath: 'Bath', Gift: 'Gift', Star: 'Star',
  Trash2: 'Trash', Apple: 'Apple', Baby: 'Baby', Backpack: 'Backpack',
  BicepsFlexed: 'Flexing', Bird: 'Bird', Bone: 'Bone', Book: 'Book',
  BrainCircuit: 'Brain', Bus: 'Bus', Calculator: 'Math', Camera: 'Camera',
  Car: 'Car', Cat: 'Cat', ChefHat: 'Chef', CircleDollarSign: 'Money',
  Clipboard: 'Clipboard', Clock: 'Clock', Cloud: 'Cloud', Coffee: 'Coffee',
  Coins: 'Coins', Cookie: 'Cookie', CookingPot: 'Cooking', Crosshair: 'Focus',
  Crown: 'Crown', Drama: 'Drama', Droplets: 'Water', Egg: 'Egg',
  Flame: 'Flame', Flower2: 'Flower', Glasses: 'Glasses',
  GraduationCap: 'School', Headphones: 'Music', Home: 'Home',
  IceCreamCone: 'Ice Cream', Laptop: 'Laptop', Layers: 'Layers',
  Lightbulb: 'Idea', List: 'List', Medal: 'Medal', Mic: 'Mic',
  Mountain: 'Hiking', Paintbrush: 'Paint', Palette: 'Art',
  PawPrint: 'Pets', Pencil: 'Pencil', PersonStanding: 'Exercise',
  Piano: 'Piano', Pizza: 'Pizza', Plane: 'Travel', Puzzle: 'Puzzle',
  Rainbow: 'Rainbow', Rocket: 'Rocket', School: 'School', Scissors: 'Craft',
  Shirt: 'Laundry', Shrub: 'Garden', Snowflake: 'Snow', Soup: 'Soup',
  Sparkles: 'Magic', Sprout: 'Plants', Swords: 'Games', Target: 'Goal',
  TestTube: 'Science', Toilet: 'Hygiene', TreePine: 'Nature',
  Trophy: 'Trophy', Tv: 'TV', Umbrella: 'Rain', Volleyball: 'Sports',
  Waves: 'Swim', Wind: 'Wind', Wrench: 'Fix',
};

function SwipeDismissSheet({ onDismiss, children, style }: { onDismiss: () => void; children: React.ReactNode; style?: object }) {
  const translateY = useRef(new Animated.Value(0)).current;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) => gs.dy > 8 && Math.abs(gs.dy) > Math.abs(gs.dx),
      onPanResponderMove: (_, gs) => {
        if (gs.dy > 0) translateY.setValue(gs.dy);
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 80 || gs.vy > 0.5) {
          Animated.timing(translateY, { toValue: 600, duration: 200, useNativeDriver: true }).start(onDismiss);
        } else {
          Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
    })
  ).current;

  return (
    <Animated.View style={[style, { transform: [{ translateY }] }]} {...panResponder.panHandlers}>
      {children}
    </Animated.View>
  );
}

type ResetMode = 'instant' | 'daily' | 'weekly' | 'monthly';
const RESET_OPTIONS: { value: ResetMode; label: string }[] = [
  { value: 'instant', label: 'Instant' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

function ResetDropdown({ value, onChange }: { value: ResetMode; onChange: (v: ResetMode) => void }) {
  const [open, setOpen] = useState(false);
  const label = RESET_OPTIONS.find(o => o.value === value)?.label ?? 'Instant';
  return (
    <>
      <TouchableOpacity
        style={rdStyles.btn}
        onPress={() => setOpen(true)}
        activeOpacity={0.8}
      >
        <Text style={rdStyles.btnText}>{label}</Text>
        <ChevronDown size={15} color={COLORS.muted} strokeWidth={2} />
      </TouchableOpacity>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={rdStyles.overlay} onPress={() => setOpen(false)}>
          <View style={rdStyles.menu}>
            {RESET_OPTIONS.map(opt => (
              <TouchableOpacity
                key={opt.value}
                style={[rdStyles.menuItem, value === opt.value && rdStyles.menuItemActive]}
                onPress={() => { onChange(opt.value); setOpen(false); }}
                activeOpacity={0.75}
              >
                <Text style={[rdStyles.menuItemText, value === opt.value && rdStyles.menuItemTextActive]}>{opt.label}</Text>
                {value === opt.value && <Check size={15} color={COLORS.accent} strokeWidth={2.5} />}
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const rdStyles = StyleSheet.create({
  btn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: COLORS.input, borderWidth: 1.5, borderColor: COLORS.blueSoft,
    borderRadius: 12, paddingHorizontal: 12, height: 44,
  },
  btnText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.text },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', paddingHorizontal: 40 },
  menu: {
    backgroundColor: COLORS.background, borderRadius: 16,
    borderWidth: 1.5, borderColor: COLORS.blueSoft,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: COLORS.white,
  },
  menuItemActive: { backgroundColor: COLORS.input },
  menuItemText: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: COLORS.muted },
  menuItemTextActive: { color: COLORS.text },
});

interface IconColorPickerProps {
  icon: string | null;
  color: string | null;
  onChangeIcon: (icon: string) => void;
  onChangeColor: (color: string) => void;
  label?: string;
  compact?: boolean;
}

function IconColorPicker({ icon, color, onChangeIcon, onChangeColor, label = 'Icon & Color', compact = false }: IconColorPickerProps) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'icon' | 'color'>('icon');
  const [search, setSearch] = useState('');
  const [pendingIcon, setPendingIcon] = useState<string | null>(null);

  const activeColor = color ?? COLORS.blue;
  const PreviewIcon = icon ? (ICON_MAP[icon] ?? Star) : Star;

  function openPicker() {
    setPendingIcon(icon);
    setSearch('');
    setStep('icon');
    setOpen(true);
  }

  function selectIcon(key: string) {
    setPendingIcon(key);
    onChangeIcon(key);
    setStep('color');
  }

  function selectColor(c: string) {
    onChangeColor(c);
    setOpen(false);
    setStep('icon');
    setSearch('');
  }

  const filtered = EDIT_ICONS.filter(({ key }) =>
    search.trim() === '' || (ICON_LABELS[key] ?? key).toLowerCase().includes(search.toLowerCase())
  );

  const DisplayIcon = pendingIcon ? (ICON_MAP[pendingIcon] ?? Star) : PreviewIcon;

  return (
    <>
      {!compact && <Text style={icpStyles.label}>{label}</Text>}
      {compact ? (
        <TouchableOpacity style={[icpStyles.previewIcon, icpStyles.compactBtn, { backgroundColor: activeColor }]} onPress={openPicker} activeOpacity={0.75}>
          <PreviewIcon size={30} color={COLORS.white} strokeWidth={1.8} />
        </TouchableOpacity>
      ) : (
      <TouchableOpacity style={icpStyles.previewBtn} onPress={openPicker} activeOpacity={0.75}>
        <View style={[icpStyles.previewIcon, { backgroundColor: activeColor + '22' }]}>
          <PreviewIcon size={22} color={activeColor} strokeWidth={1.8} />
        </View>
        <View style={icpStyles.previewText}>
          <Text style={icpStyles.previewTitle}>{icon ? (ICON_LABELS[icon] ?? icon) : 'Default'}</Text>
          <Text style={icpStyles.previewSub}>Tap to change</Text>
        </View>
        <View style={[icpStyles.colorDot, { backgroundColor: activeColor }]} />
      </TouchableOpacity>
      )}

      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={icpStyles.overlay} onPress={() => setOpen(false)}>
          <Pressable style={icpStyles.panel} onPress={() => {}}>
            {/* Header */}
            <View style={icpStyles.panelHeader}>
              <Text style={icpStyles.panelTitle}>
                {step === 'icon' ? 'Choose an Icon' : 'Choose a Color'}
              </Text>
              <TouchableOpacity onPress={() => setOpen(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <CircleX size={20} color={COLORS.muted} />
              </TouchableOpacity>
            </View>

            {step === 'icon' && (
              <>
                <TextInput
                  style={icpStyles.searchInput}
                  placeholder="Search icons…"
                  placeholderTextColor={COLORS.lightMuted}
                  value={search}
                  onChangeText={setSearch}
                  autoCorrect={false}
                />
                <ScrollView style={icpStyles.iconScroll} contentContainerStyle={icpStyles.iconGrid} showsVerticalScrollIndicator={false}>
                  {filtered.map(({ key, Icon }) => {
                    const sel = (pendingIcon ?? icon) === key;
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[icpStyles.iconCell, sel && { borderColor: activeColor, backgroundColor: activeColor + '18' }]}
                        onPress={() => selectIcon(key)}
                        activeOpacity={0.7}
                      >
                        <Icon size={20} color={sel ? activeColor : COLORS.muted} strokeWidth={1.8} />
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </>
            )}

            {step === 'color' && (
              <View style={icpStyles.colorStepWrap}>
                <View style={icpStyles.colorPreviewRow}>
                  <View style={[icpStyles.colorPreviewIcon, { backgroundColor: (color ?? COLORS.blue) + '22' }]}>
                    <DisplayIcon size={28} color={color ?? COLORS.blue} strokeWidth={1.8} />
                  </View>
                  <Text style={icpStyles.colorPreviewHint}>Pick a color</Text>
                  <TouchableOpacity onPress={() => setStep('icon')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={icpStyles.backLink}>Back</Text>
                  </TouchableOpacity>
                </View>
                <View style={icpStyles.colorGrid}>
                  {EDIT_COLORS.map(c => {
                    const sel = color === c;
                    return (
                      <TouchableOpacity
                        key={c}
                        style={[icpStyles.colorCell, { backgroundColor: c }, sel && icpStyles.colorCellSelected]}
                        onPress={() => selectColor(c)}
                        activeOpacity={0.75}
                      >
                        {sel && <Check size={16} color={COLORS.white} strokeWidth={3} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const icpStyles = StyleSheet.create({
  label: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.muted, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 8 },
  previewBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: COLORS.input, borderWidth: 1.5, borderColor: COLORS.blueSoft,
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 16,
  },
  previewIcon: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  compactBtn: { width: 64, height: 64, borderRadius: 18 },
  previewText: { flex: 1 },
  previewTitle: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.text },
  previewSub: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted, marginTop: 2 },
  colorDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.2)' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  panel: {
    backgroundColor: COLORS.background, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 36, height: 420,
  },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  panelTitle: { fontFamily: 'Inter-Bold', fontSize: 18, color: COLORS.text },
  searchInput: {
    backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8,
    fontFamily: 'Inter-Regular', fontSize: 13, color: COLORS.text, marginBottom: 10,
  },
  iconScroll: { flex: 1 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 },
  iconCell: {
    width: 52, height: 52, borderRadius: 12,
    backgroundColor: COLORS.white, borderWidth: 1.5, borderColor: COLORS.border,
    justifyContent: 'center', alignItems: 'center',
  },
  colorStepWrap: { paddingTop: 4 },
  colorPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24 },
  colorPreviewIcon: { width: 48, height: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  colorPreviewHint: { fontFamily: 'Inter-Regular', fontSize: 13, color: COLORS.muted, flex: 1 },
  backLink: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.accent },
  colorGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  colorCell: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  colorCellSelected: { borderWidth: 3, borderColor: COLORS.white },
});

// ─── Shared helpers ───────────────────────────────────────────────────────────

const ICON_MAP: Record<string, FC<LucideProps>> = {
  Music, Bed, Zap, Utensils, Trash2, BookOpen, Dumbbell, Bike,
  ShoppingCart, Dog, Brush, Heart, Leaf, Sun, Moon, Smile,
  Gamepad2, Bath, Star, Gift,
  Apple, Baby, Backpack, BicepsFlexed, Bird, Bone, Book, BrainCircuit,
  Bus, Calculator, Camera, Car, Cat, ChefHat, CircleDollarSign, Clipboard,
  Clock, Cloud, Coffee, Coins, Cookie, CookingPot, Crosshair, Crown,
  Drama, Droplets, Egg, Flame, Flower2, Glasses, GraduationCap,
  Headphones, Home, IceCreamCone, Laptop, Layers, Lightbulb, List,
  Medal, Mic, Mountain, Paintbrush, Palette, PawPrint,
  Pencil: PencilIcon, PersonStanding, Piano, Pizza, Plane, Puzzle, Rainbow,
  Rocket, School, Scissors, Shirt, Shrub, Snowflake, Soup,
  Sparkles, Sprout, Swords, Target, TestTube, Toilet, TreePine,
  Trophy, Tv, Umbrella, Volleyball, Waves, Wind, Wrench,
};

function TaskIcon({ name, color }: { name: string | null; color: string | null }) {
  const bg = color ?? COLORS.border;
  const Icon = name ? (ICON_MAP[name] ?? Star) : Star;
  return (
    <View style={[styles.taskIconWrap, { backgroundColor: bg + '25' }]}>
      <Icon size={17} color={bg} strokeWidth={2} />
    </View>
  );
}

function childDisplayName(c: ChildProfile) {
  return c.display_name ?? c.first_name ?? c.child_name;
}

function calcAge(dob: string | null) {
  if (!dob) return null;
  return Math.floor((Date.now() - new Date(dob).getTime()) / (1000 * 60 * 60 * 24 * 365.25));
}

function initials(name: string) {
  const parts = name.trim().split(' ');
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase().slice(0, 2);
}

// ─── Contact detail ───────────────────────────────────────────────────────────

function InfoRow({
  icon,
  label,
  value,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  onPress?: () => void;
}) {
  const inner = (
    <View style={styles.infoRow}>
      <View style={styles.infoIcon}>{icon}</View>
      <View style={styles.infoText}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={[styles.infoValue, onPress && styles.infoValueLink]} numberOfLines={3}>{value}</Text>
      </View>
      {onPress && <ExternalLink size={14} color={COLORS.accent} />}
    </View>
  );
  return onPress ? (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7}>{inner}</TouchableOpacity>
  ) : inner;
}

function ContactDetail({ contact }: { contact: Contact }) {
  const avatarColor = contact.color ?? COLORS.border;
  const hasDetails = contact.email || contact.phone || contact.address || contact.company_name || contact.website;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <LinearGradient colors={[COLORS.white, COLORS.background]} style={styles.profileCard}>
        <View style={[styles.avatarCircle, { backgroundColor: avatarColor }]}>
          <Text style={styles.avatarFallbackText}>{initials(contact.name)}</Text>
        </View>
        <Text style={styles.profileName}>{contact.name}</Text>
        <View style={styles.profileMeta}>
          {contact.group_name && (
            <View style={styles.groupChip}>
              <Text style={styles.groupChipText}>{contact.group_name}</Text>
            </View>
          )}
          {contact.company_name && (
            <Text style={styles.ageText}>{contact.company_name}</Text>
          )}
        </View>
      </LinearGradient>

      {(contact.email || contact.phone) && (
        <View style={styles.quickActions}>
          {contact.email && (
            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => Linking.openURL(`mailto:${contact.email}`)}
              activeOpacity={0.7}
            >
              <View style={styles.quickActionIcon}>
                <Mail size={20} color={COLORS.accent} />
              </View>
              <Text style={styles.quickActionLabel}>Email</Text>
            </TouchableOpacity>
          )}
          {contact.phone && (
            <TouchableOpacity
              style={styles.quickAction}
              onPress={() => Linking.openURL(`tel:${contact.phone}`)}
              activeOpacity={0.7}
            >
              <View style={styles.quickActionIcon}>
                <Phone size={20} color={COLORS.green} />
              </View>
              <Text style={styles.quickActionLabel}>Call</Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {hasDetails && (
        <View style={styles.card}>
          <Text style={styles.cardSectionTitle}>Contact Info</Text>
          {contact.email && (
            <InfoRow
              icon={<Mail size={15} color={COLORS.accent} />}
              label="Email"
              value={contact.email}
              onPress={() => Linking.openURL(`mailto:${contact.email}`)}
            />
          )}
          {contact.phone && (
            <InfoRow
              icon={<Phone size={15} color={COLORS.green} />}
              label="Phone"
              value={contact.phone}
              onPress={() => Linking.openURL(`tel:${contact.phone}`)}
            />
          )}
          {contact.address && (
            <InfoRow
              icon={<MapPin size={15} color="#fb923c" />}
              label="Address"
              value={contact.address}
            />
          )}
          {contact.company_name && (
            <InfoRow
              icon={<Building2 size={15} color="#a78bfa" />}
              label="Company"
              value={contact.company_name}
            />
          )}
          {contact.website && (
            <InfoRow
              icon={<Globe size={15} color="#38bdf8" />}
              label="Website"
              value={contact.website}
              onPress={() => {
                const url = contact.website!.startsWith('http') ? contact.website! : `https://${contact.website}`;
                Linking.openURL(url);
              }}
            />
          )}
        </View>
      )}

      {contact.tags && contact.tags.length > 0 && (
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Tag size={14} color={COLORS.muted} />
            <Text style={styles.cardSectionTitle}>Tags</Text>
          </View>
          <View style={styles.tagsWrap}>
            {contact.tags.map((tag, i) => (
              <View key={i} style={styles.tag}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {contact.notes && (
        <View style={styles.card}>
          <View style={styles.cardTitleRow}>
            <FileText size={14} color={COLORS.muted} />
            <Text style={styles.cardSectionTitle}>Notes</Text>
          </View>
          <Text style={styles.notesText}>{contact.notes}</Text>
        </View>
      )}

      {!hasDetails && !contact.notes && (!contact.tags || contact.tags.length === 0) && (
        <View style={[styles.card, { alignItems: 'center', paddingVertical: 24 }]}>
          <Text style={styles.emptyMsg}>No additional details on file.</Text>
        </View>
      )}
    </ScrollView>
  );
}

// ─── Child detail ─────────────────────────────────────────────────────────────

const EDIT_ICONS: { key: string; Icon: FC<LucideProps> }[] = [
  { key: 'Star', Icon: Star },
  { key: 'Heart', Icon: Heart },
  { key: 'Trophy', Icon: Trophy },
  { key: 'Medal', Icon: Medal },
  { key: 'Crown', Icon: Crown },
  { key: 'Sparkles', Icon: Sparkles },
  { key: 'Smile', Icon: Smile },
  { key: 'Gift', Icon: Gift },
  { key: 'Rocket', Icon: Rocket },
  { key: 'Rainbow', Icon: Rainbow },
  { key: 'Utensils', Icon: Utensils },
  { key: 'Pizza', Icon: Pizza },
  { key: 'Cookie', Icon: Cookie },
  { key: 'Apple', Icon: Apple },
  { key: 'IceCreamCone', Icon: IceCreamCone },
  { key: 'Egg', Icon: Egg },
  { key: 'Soup', Icon: Soup },
  { key: 'CookingPot', Icon: CookingPot },
  { key: 'ChefHat', Icon: ChefHat },
  { key: 'Coffee', Icon: Coffee },
  { key: 'BookOpen', Icon: BookOpen },
  { key: 'Book', Icon: Book },
  { key: 'GraduationCap', Icon: GraduationCap },
  { key: 'School', Icon: School },
  { key: 'Backpack', Icon: Backpack },
  { key: 'Pencil', Icon: PencilIcon },
  { key: 'Calculator', Icon: Calculator },
  { key: 'BrainCircuit', Icon: BrainCircuit },
  { key: 'Lightbulb', Icon: Lightbulb },
  { key: 'TestTube', Icon: TestTube },
  { key: 'Dumbbell', Icon: Dumbbell },
  { key: 'Bike', Icon: Bike },
  { key: 'BicepsFlexed', Icon: BicepsFlexed },
  { key: 'PersonStanding', Icon: PersonStanding },
  { key: 'Volleyball', Icon: Volleyball },
  { key: 'Target', Icon: Target },
  { key: 'Swords', Icon: Swords },
  { key: 'Mountain', Icon: Mountain },
  { key: 'Waves', Icon: Waves },
  { key: 'Crosshair', Icon: Crosshair },
  { key: 'Bath', Icon: Bath },
  { key: 'Toilet', Icon: Toilet },
  { key: 'Bed', Icon: Bed },
  { key: 'Moon', Icon: Moon },
  { key: 'Droplets', Icon: Droplets },
  { key: 'Shirt', Icon: Shirt },
  { key: 'Home', Icon: Home },
  { key: 'Trash2', Icon: Trash2 },
  { key: 'Clipboard', Icon: Clipboard },
  { key: 'List', Icon: List },
  { key: 'Dog', Icon: Dog },
  { key: 'Cat', Icon: Cat },
  { key: 'Bird', Icon: Bird },
  { key: 'PawPrint', Icon: PawPrint },
  { key: 'Bone', Icon: Bone },
  { key: 'Shrub', Icon: Shrub },
  { key: 'Leaf', Icon: Leaf },
  { key: 'Sprout', Icon: Sprout },
  { key: 'TreePine', Icon: TreePine },
  { key: 'Flower2', Icon: Flower2 },
  { key: 'Sun', Icon: Sun },
  { key: 'Cloud', Icon: Cloud },
  { key: 'Snowflake', Icon: Snowflake },
  { key: 'Umbrella', Icon: Umbrella },
  { key: 'Wind', Icon: Wind },
  { key: 'Music', Icon: Music },
  { key: 'Headphones', Icon: Headphones },
  { key: 'Mic', Icon: Mic },
  { key: 'Piano', Icon: Piano },
  { key: 'Drama', Icon: Drama },
  { key: 'Palette', Icon: Palette },
  { key: 'Paintbrush', Icon: Paintbrush },
  { key: 'Brush', Icon: Brush },
  { key: 'Camera', Icon: Camera },
  { key: 'Scissors', Icon: Scissors },
  { key: 'Gamepad2', Icon: Gamepad2 },
  { key: 'Puzzle', Icon: Puzzle },
  { key: 'Laptop', Icon: Laptop },
  { key: 'Tv', Icon: Tv },
  { key: 'ShoppingCart', Icon: ShoppingCart },
  { key: 'Coins', Icon: Coins },
  { key: 'CircleDollarSign', Icon: CircleDollarSign },
  { key: 'Zap', Icon: Zap },
  { key: 'Flame', Icon: Flame },
  { key: 'Car', Icon: Car },
  { key: 'Bus', Icon: Bus },
  { key: 'Plane', Icon: Plane },
  { key: 'Baby', Icon: Baby },
  { key: 'Layers', Icon: Layers },
  { key: 'Clock', Icon: Clock },
  { key: 'Glasses', Icon: Glasses },
  { key: 'Wrench', Icon: Wrench },
];

const EDIT_COLORS = [
  COLORS.yellow, '#ef4444', '#10b981', COLORS.accent,
  '#06b6d4', '#8b5cf6', '#ec4899', '#f97316',
  '#84cc16', COLORS.muted,
];

type Tab = 'Tasks' | 'Rewards' | 'Activity';

interface MenuState { visible: boolean; itemId: string | null; type: 'task' | 'reward'; }

type SectionParam = 'tasks' | 'rewards' | 'activity';

function ChildDetail({ childId, profile, section, menuOpen, onMenuOpenChange }: { childId: string; profile: { id: string }; section?: SectionParam | null; menuOpen: boolean; onMenuOpenChange: (open: boolean) => void }) {
  const { openProfile } = useProfile();
  const { reportScroll } = useAppNavigation();
  const [child, setChild] = useState<ChildProfile | null>(null);
  const [levelName, setLevelName] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [completions, setCompletions] = useState<Completion[]>([]);
  const [activityCompletions, setActivityCompletions] = useState<Completion[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [pendingRedemptions, setPendingRedemptions] = useState<Record<string, string>>({}); // rewardId -> redemptionId
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // The parent child profile uses the bottom bar as its only section switcher.
  const bottomNavSection: Tab =
    section === 'rewards' ? 'Rewards' : section === 'activity' ? 'Activity' : 'Tasks';
  const shownTab: Tab = bottomNavSection;
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuState>({ visible: false, itemId: null, type: 'task' });
  const [activityLimit, setActivityLimit] = useState(10);
  const [awardModal, setAwardModal] = useState<{ task: Task | null } | null>(null);
  const [awardStarsInput, setAwardStarsInput] = useState('0');
  const [awardNote, setAwardNote] = useState('');
  const [awardCustomReason, setAwardCustomReason] = useState('');

  const [editSheet, setEditSheet] = useState<Task | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editIcon, setEditIcon] = useState<string | null>(null);
  const [editColor, setEditColor] = useState<string | null>(null);
  const [editStars, setEditStars] = useState('1');
  const [editResetMode, setEditResetMode] = useState<'instant' | 'daily' | 'weekly' | 'monthly'>('instant');
  const [editSaving, setEditSaving] = useState(false);

  const [createSheet, setCreateSheet] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [createIcon, setCreateIcon] = useState<string | null>(null);
  const [createColor, setCreateColor] = useState<string | null>(null);
  const [createStars, setCreateStars] = useState('1');
  const [createResetMode, setCreateResetMode] = useState<'instant' | 'daily' | 'weekly' | 'monthly'>('instant');
  const [createSaving, setCreateSaving] = useState(false);

  const [createRewardSheet, setCreateRewardSheet] = useState(false);
  const [createRewardTitle, setCreateRewardTitle] = useState('');
  const [createRewardDescription, setCreateRewardDescription] = useState('');
  const [createRewardIcon, setCreateRewardIcon] = useState<string | null>(null);
  const [createRewardColor, setCreateRewardColor] = useState<string | null>(null);
  const [createRewardStars, setCreateRewardStars] = useState('10');
  const [createRewardSaving, setCreateRewardSaving] = useState(false);

  const [editProfileSheet, setEditProfileSheet] = useState(false);
  const [editProfileFirstName, setEditProfileFirstName] = useState('');
  const [editProfileLastName, setEditProfileLastName] = useState('');
  const [editProfileDisplayName, setEditProfileDisplayName] = useState('');
  const [editProfileDob, setEditProfileDob] = useState('');
  const [editProfileAvatar, setEditProfileAvatar] = useState('');
  const [editProfileSaving, setEditProfileSaving] = useState(false);
  const [editProfileError, setEditProfileError] = useState<string | null>(null);

  useEffect(() => { load(); }, [childId, openProfile]);

  async function load() {
    try {
      const todayStart = new Date(new Date().toLocaleDateString('en-CA')).toISOString();

    const [childRes, taskRes, completionRes, activityRes, rewardRes, redemptionRes] = await Promise.all([
      supabase
        .from('child_profiles')
        .select('id, child_name, first_name, last_name, display_name, date_of_birth, stars_balance, cash_balance, current_permission_level, avatar_url, family_role')
        .eq('id', childId)
        .maybeSingle(),
      supabase
        .from('tasks')
        .select('id, title, description, icon, color, star_reward, reset_mode')
        .eq('assigned_to_child_id', childId)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('task_completions')
        .select('id, task_id, status, stars_earned, note, created_at')
        .eq('child_profile_id', childId)
        .gte('created_at', todayStart)
        .order('created_at', { ascending: false }),
      supabase
        .from('task_completions')
        .select('id, task_id, status, stars_earned, note, created_at')
        .eq('child_profile_id', childId)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('rewards')
        .select('id, title, description, star_cost, icon, color, status, image_url')
        .eq('profile_id', profile.id)
        .eq('assigned_to_child_id', childId)
        .eq('is_active', true)
        .order('created_at', { ascending: false }),
      supabase
        .from('reward_redemptions')
        .select('id, reward_id')
        .eq('child_profile_id', childId)
        .eq('status', 'pending'),
    ]);

    const childData = childRes.data;
    setChild(childData);
    if (childData) {
      openProfile({
        id: childData.id,
        kind: 'child',
        label: childDisplayName(childData),
        avatarUrl: childData.avatar_url,
        childId: childData.id,
      });
    }
    setTasks(taskRes.data ?? []);
    setCompletions(completionRes.data ?? []);
    setActivityCompletions(activityRes.data ?? []);
    setRewards(rewardRes.data ?? []);
    const redMap: Record<string, string> = {};
    for (const r of (redemptionRes.data ?? [])) redMap[r.reward_id] = r.id;
    setPendingRedemptions(redMap);

    if (childData?.current_permission_level != null) {
      const { data: lvl } = await supabase
        .from('permission_levels')
        .select('level_number, level_name')
        .eq('level_number', childData.current_permission_level)
        .maybeSingle();
      setLevelName((lvl as PermissionLevel | null)?.level_name ?? null);
    }

    setActivityLimit(10);
    setLoadError(null);
    } catch {
      setChild(null);
      setLoadError('We could not load this child’s dashboard. Pull to refresh and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function approveCompletion(completionId: string) {
    setActionLoading(completionId);
    await supabase.rpc('approve_task_completion', { p_completion_id: completionId });
    await load();
    setActionLoading(null);
  }

  async function rejectCompletion(completionId: string) {
    setActionLoading(completionId);
    await supabase.from('task_completions').update({ status: 'rejected', reviewed_at: new Date().toISOString() }).eq('id', completionId);
    await load();
    setActionLoading(null);
  }

  async function redeemReward(reward: Reward) {
    const cost = reward.star_cost ?? 0;
    setActionLoading('redeem-' + reward.id);
    await supabase.from('rewards').update({ status: 'redeemed', redeemed_at: new Date().toISOString(), redeemed_by_child_id: childId }).eq('id', reward.id);
    await supabase.from('child_profiles').update({ stars_balance: (child?.stars_balance ?? 0) - cost }).eq('id', childId);
    await load();
    setActionLoading(null);
  }

  async function approveRedemption(redemptionId: string, reward: Reward) {
    const cost = reward.star_cost ?? 0;
    setActionLoading('approve-redemption-' + redemptionId);
    await supabase.from('reward_redemptions').update({ status: 'approved', approved_at: new Date().toISOString() }).eq('id', redemptionId);
    await supabase.from('rewards').update({ status: 'redeemed', redeemed_at: new Date().toISOString(), redeemed_by_child_id: childId }).eq('id', reward.id);
    await supabase.from('child_profiles').update({ stars_balance: Math.max(0, (child?.stars_balance ?? 0) - cost) }).eq('id', childId);
    await load();
    setActionLoading(null);
  }

  async function rejectRedemption(redemptionId: string) {
    setActionLoading('reject-redemption-' + redemptionId);
    await supabase.from('reward_redemptions').update({ status: 'rejected' }).eq('id', redemptionId);
    await load();
    setActionLoading(null);
  }

  function openAwardModal(task: Task | null) {
    setAwardStarsInput(task ? String(task.star_reward ?? 1) : '1');
    setAwardNote('');
    setAwardCustomReason('');
    setAwardModal({ task });
  }

  async function confirmAward() {
    if (!awardModal) return;
    const task = awardModal.task;
    const stars = Math.max(0, parseInt(awardStarsInput, 10) || 0);
    const loadingKey = task ? 'award-' + task.id : 'award-bonus';
    setAwardModal(null);
    setActionLoading(loadingKey);
    const record: Record<string, unknown> = {
      child_profile_id: childId,
      status: 'approved',
      stars_earned: stars,
      note: (task ? awardNote.trim() : awardCustomReason.trim()) || null,
      completed_at: new Date().toISOString(),
      reviewed_at: new Date().toISOString(),
    };
    if (task) record.task_id = task.id;
    await supabase.from('task_completions').insert(record);
    await supabase.from('child_profiles').update({ stars_balance: (child?.stars_balance ?? 0) + stars }).eq('id', childId);
    await load();
    setActionLoading(null);
  }

  function openEditSheet(task: Task) {
    setEditTitle(task.title);
    setEditDescription(task.description ?? '');
    setEditIcon(task.icon);
    setEditColor(task.color);
    setEditStars(String(task.star_reward ?? 1));
    setEditResetMode((['instant', 'daily', 'weekly', 'monthly'].includes(task.reset_mode) ? task.reset_mode : 'instant') as 'instant' | 'daily' | 'weekly' | 'monthly');
    setEditSheet(task);
  }

  async function saveEdit() {
    if (!editSheet || !editTitle.trim()) return;
    setEditSaving(true);
    await supabase.from('tasks').update({
      title: editTitle.trim(),
      description: editDescription.trim() || null,
      icon: editIcon,
      color: editColor,
      star_reward: Math.max(0, parseInt(editStars, 10) || 0),
      reset_mode: editResetMode,
      // legacy web-app fields kept in sync with reset_mode
      frequency: editResetMode === 'instant' ? 'always_available' : 'once',
      repeatable: editResetMode === 'instant',
    }).eq('id', editSheet.id);
    setEditSheet(null);
    setEditSaving(false);
    await load();
  }

  function openCreateSheet() {
    setCreateTitle('');
    setCreateDescription('');
    setCreateIcon(null);
    setCreateColor(null);
    setCreateStars('1');
    setCreateResetMode('instant');
    setCreateSheet(true);
  }

  async function saveCreate() {
    if (!createTitle.trim() || !profile) return;
    setCreateSaving(true);
    await supabase.from('tasks').insert({
      title: createTitle.trim(),
      description: createDescription.trim() || null,
      icon: createIcon,
      color: createColor,
      star_reward: Math.max(0, parseInt(createStars, 10) || 0),
      reset_mode: createResetMode,
      // legacy web-app fields kept in sync with reset_mode
      frequency: createResetMode === 'instant' ? 'always_available' : 'once',
      repeatable: createResetMode === 'instant',
      requires_approval: true,
      assigned_to_child_id: childId,
      profile_id: profile.id,
      is_active: true,
    });
    setCreateSheet(false);
    setCreateSaving(false);
    await load();
  }

  function openCreateRewardSheet() {
    setCreateRewardTitle('');
    setCreateRewardDescription('');
    setCreateRewardIcon(null);
    setCreateRewardColor(null);
    setCreateRewardStars('10');
    setCreateRewardSheet(true);
  }

  async function saveCreateReward() {
    if (!createRewardTitle.trim() || !profile) return;
    setCreateRewardSaving(true);
    await supabase.from('rewards').insert({
      title: createRewardTitle.trim(),
      description: createRewardDescription.trim() || null,
      icon: createRewardIcon,
      color: createRewardColor,
      star_cost: Math.max(0, parseInt(createRewardStars, 10) || 0),
      assigned_to_child_id: childId,
      profile_id: profile.id,
      is_active: true,
      status: 'active',
    });
    setCreateRewardSheet(false);
    setCreateRewardSaving(false);
    await load();
  }

  function openEditProfile() {
    if (!child) return;
    setEditProfileFirstName(child.first_name ?? '');
    setEditProfileLastName(child.last_name ?? '');
    setEditProfileDisplayName(child.display_name ?? '');
    setEditProfileDob(child.date_of_birth ?? '');
    setEditProfileAvatar(child.avatar_url ?? '');
    setEditProfileError(null);
    setEditProfileSheet(true);
  }

  async function saveEditProfile() {
    if (!child) return;
    setEditProfileSaving(true);
    setEditProfileError(null);
    const firstName = editProfileFirstName.trim();
    const lastName = editProfileLastName.trim();
    const displayName = editProfileDisplayName.trim();
    const dob = editProfileDob.trim();
    const avatarUrl = editProfileAvatar.trim();

    // Basic DOB validation
    if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      setEditProfileError('Date of birth must be YYYY-MM-DD');
      setEditProfileSaving(false);
      return;
    }

    const updates: Record<string, string | null> = {
      first_name: firstName || null,
      last_name: lastName || null,
      display_name: displayName || null,
      date_of_birth: dob || null,
      avatar_url: avatarUrl || null,
      child_name: firstName && lastName ? `${firstName} ${lastName}` : firstName || child.child_name,
    };

    const { error } = await supabase.from('child_profiles').update(updates).eq('id', childId);
    if (error) {
      setEditProfileError(error.message);
      setEditProfileSaving(false);
      return;
    }
    setEditProfileSheet(false);
    setEditProfileSaving(false);
    await load();
  }

  function openMenu(itemId: string, type: 'task' | 'reward') { setMenu({ visible: true, itemId, type }); }
  function closeMenu() { setMenu({ visible: false, itemId: null, type: 'task' }); }

  function handleMenuEdit() {
    if (!menu.itemId || menu.type !== 'task') { closeMenu(); return; }
    const task = tasks.find(t => t.id === menu.itemId);
    closeMenu();
    if (task) openEditSheet(task);
  }

  function handleMenuDelete() {
    closeMenu();
    if (!menu.itemId) return;
    const id = menu.itemId;
    const isTask = menu.type === 'task';
    Alert.alert(
      isTask ? 'Delete Task' : 'Delete Reward',
      isTask ? 'Remove this task from the child?' : 'Remove this reward?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: async () => { await supabase.from(isTask ? 'tasks' : 'rewards').update({ is_active: false }).eq('id', id); load(); } },
      ]
    );
  }

  function latestActiveCompletion(taskId: string) {
    const task = tasks.find(t => t.id === taskId);
    const resetMode = task?.reset_mode ?? 'daily';
    const completion = completions.find(c => c.task_id === taskId && c.status !== 'rejected') ?? null;
    if (resetMode === 'instant' && completion?.status === 'approved') return null;
    return completion;
  }

  if (loading) {
    return <View style={styles.loadingCenter}><ActivityIndicator color={COLORS.accent} size="large" /></View>;
  }

  if (loadError) {
    return (
      <View style={styles.loadingCenter}>
        <Text style={styles.errorText}>{loadError}</Text>
        <TouchableOpacity onPress={() => { setLoading(true); void load(); }} style={styles.backBtnAlt}>
          <Text style={styles.backBtnAltText}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!child) {
    return (
      <View style={styles.loadingCenter}>
        <Text style={styles.errorText}>Not found.</Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtnAlt}>
          <Text style={styles.backBtnAltText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const name = childDisplayName(child);
  const childAge = calcAge(child.date_of_birth);
  const menuSection: ProfileSection = bottomNavSection === 'Rewards' ? 'rewards' : bottomNavSection === 'Activity' ? 'activity' : 'tasks';

  return (
    <>
      <ProfileSideMenu
        visible={menuOpen}
        onClose={() => onMenuOpenChange(false)}
        name={name}
        avatarUrl={child.avatar_url}
        activeSection={menuSection}
        onSelectSection={(s) => router.setParams({ section: s })}
        onOpenSettings={openEditProfile}
      />
      <Modal transparent visible={menu.visible} animationType="fade" onRequestClose={closeMenu}>
        <Pressable style={styles.menuOverlay} onPress={closeMenu}>
          <View style={styles.menuPopover}>
            <TouchableOpacity style={styles.menuItem} onPress={handleMenuEdit}>
              <Pencil size={15} color={COLORS.accent} />
              <Text style={styles.menuItemText}>Edit</Text>
            </TouchableOpacity>
            <View style={styles.menuDivider} />
            <TouchableOpacity style={styles.menuItem} onPress={handleMenuDelete}>
              <Trash2 size={15} color={COLORS.red} />
              <Text style={[styles.menuItemText, { color: COLORS.red }]}>Delete</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>

      <Modal transparent visible={!!awardModal} animationType="slide" onRequestClose={() => setAwardModal(null)}>
        <Pressable style={styles.sheetOverlay} onPress={() => setAwardModal(null)}>
          <SwipeDismissSheet onDismiss={() => setAwardModal(null)} style={styles.awardSheet}>
            <View style={styles.sheetHandle} />

            {awardModal?.task ? (
              <View style={[styles.awardSheetIcon, { backgroundColor: (awardModal.task.color ?? COLORS.yellow) + '20', borderColor: (awardModal.task.color ?? COLORS.yellow) + '40' }]}>
                {(() => {
                  const IconComp = awardModal.task.icon ? (ICON_MAP[awardModal.task.icon] ?? Star) : Star;
                  return <IconComp size={36} color={awardModal.task.color ?? COLORS.yellow} strokeWidth={1.5} />;
                })()}
              </View>
            ) : (
              <View style={[styles.awardSheetIcon, { backgroundColor: '#f59e0b20', borderColor: '#f59e0b40' }]}>
                <Sparkles size={36} color="#f59e0b" strokeWidth={1.5} />
              </View>
            )}

            <Text style={styles.sheetTitle}>{awardModal?.task ? awardModal.task.title : 'Bonus Stars'}</Text>

            {!awardModal?.task && (
              <TextInput
                style={[styles.awardNoteInput, { marginTop: 12 }]}
                value={awardCustomReason}
                onChangeText={setAwardCustomReason}
                placeholder="Reason, e.g. Helped a friend"
                placeholderTextColor="#475569"
                returnKeyType="next"
              />
            )}

            <View style={styles.awardStarRow}>
              <TouchableOpacity
                style={styles.awardStepBtn}
                onPress={() => setAwardStarsInput(s => String(Math.max(0, (parseInt(s, 10) || 0) - 1)))}
                activeOpacity={0.7}
              >
                <Text style={styles.awardStepBtnText}>−</Text>
              </TouchableOpacity>
              <View style={styles.awardStarInputWrap}>
                <Star size={15} color="#f59e0b" fill="#f59e0b" />
                <TextInput
                  style={styles.awardStarInput}
                  value={awardStarsInput}
                  onChangeText={v => setAwardStarsInput(v.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  selectTextOnFocus
                />
              </View>
              <TouchableOpacity
                style={styles.awardStepBtn}
                onPress={() => setAwardStarsInput(s => String((parseInt(s, 10) || 0) + 1))}
                activeOpacity={0.7}
              >
                <Text style={styles.awardStepBtnText}>+</Text>
              </TouchableOpacity>
            </View>

            {awardModal?.task && (
              <TextInput
                style={styles.awardNoteInput}
                value={awardNote}
                onChangeText={setAwardNote}
                placeholder="Add a message, e.g. Great job! (optional)"
                placeholderTextColor="#475569"
                returnKeyType="done"
              />
            )}

            <TouchableOpacity style={styles.awardConfirmBtn} onPress={confirmAward} activeOpacity={0.85}>
              <Star size={20} color="#000" fill="#000" />
              <Text style={styles.awardConfirmText}>Award {awardStarsInput || '0'} Stars</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.awardCancelBtn} onPress={() => setAwardModal(null)}>
              <Text style={styles.awardCancelText}>Cancel</Text>
            </TouchableOpacity>
          </SwipeDismissSheet>
        </Pressable>
      </Modal>

      <Modal transparent visible={!!editSheet} animationType="slide" onRequestClose={() => setEditSheet(null)}>
        <Pressable style={styles.sheetOverlay} onPress={() => setEditSheet(null)}>
          <SwipeDismissSheet onDismiss={() => setEditSheet(null)} style={[styles.awardSheet, { alignItems: 'stretch', paddingBottom: 48 }]}>
            <View style={[styles.sheetHandle, { alignSelf: 'center' }]} />

            <View style={{ alignItems: 'center', marginBottom: 20 }}>
              <IconColorPicker
                compact
                icon={editIcon}
                color={editColor}
                onChangeIcon={setEditIcon}
                onChangeColor={setEditColor}
              />
              <Text style={[styles.sheetTitle, { textAlign: 'center', fontSize: 20, marginTop: 10, marginBottom: 0 }]}>Edit Task</Text>
            </View>

            <Text style={styles.editLabel}>Title</Text>
            <TextInput
              style={styles.editInput}
              value={editTitle}
              onChangeText={setEditTitle}
              placeholder="Task title"
              placeholderTextColor="#475569"
              returnKeyType="next"
            />

            <Text style={[styles.editLabel, { marginTop: 14 }]}>Description (optional)</Text>
            <TextInput
              style={[styles.editInput, { minHeight: 60, textAlignVertical: 'top' }]}
              value={editDescription}
              onChangeText={setEditDescription}
              placeholder="Short description..."
              placeholderTextColor="#475569"
              multiline
              returnKeyType="done"
            />

            <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 10, marginTop: 14 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.editLabel, { marginBottom: 8 }]}>Stars</Text>
                <View style={[styles.editStarRow, { marginBottom: 0 }]}>
                  <TouchableOpacity style={styles.awardStepBtn} onPress={() => setEditStars(s => String(Math.max(0, (parseInt(s, 10) || 0) - 1)))} activeOpacity={0.7}>
                    <Text style={styles.awardStepBtnText}>−</Text>
                  </TouchableOpacity>
                  <View style={styles.editStarInputWrap}>
                    <Star size={15} color="#f59e0b" fill="#f59e0b" />
                    <TextInput
                      style={styles.awardStarInput}
                      value={editStars}
                      onChangeText={v => setEditStars(v.replace(/[^0-9]/g, ''))}
                      keyboardType="number-pad"
                      selectTextOnFocus
                    />
                  </View>
                  <TouchableOpacity style={styles.awardStepBtn} onPress={() => setEditStars(s => String((parseInt(s, 10) || 0) + 1))} activeOpacity={0.7}>
                    <Text style={styles.awardStepBtnText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={{ width: 140, alignSelf: 'stretch', justifyContent: 'flex-end' }}>
                <Text style={[styles.editLabel, { marginBottom: 8 }]}>Schedule</Text>
                <ResetDropdown value={editResetMode} onChange={setEditResetMode} />
              </View>
            </View>

            <TouchableOpacity
              style={[styles.awardConfirmBtn, { marginTop: 24, backgroundColor: COLORS.blue }, (!editTitle.trim() || editSaving) && { opacity: 0.5 }]}
              onPress={saveEdit}
              disabled={!editTitle.trim() || editSaving}
              activeOpacity={0.85}
            >
              {editSaving
                ? <ActivityIndicator color={COLORS.white} size={18} />
                : <><Check size={18} color={COLORS.white} strokeWidth={2.5} /><Text style={[styles.awardConfirmText, { color: COLORS.white }]}>Save Changes</Text></>
              }
            </TouchableOpacity>

            <TouchableOpacity style={styles.awardCancelBtn} onPress={() => setEditSheet(null)}>
              <Text style={styles.awardCancelText}>Cancel</Text>
            </TouchableOpacity>
          </SwipeDismissSheet>
        </Pressable>
      </Modal>

      <Modal transparent visible={createSheet} animationType="slide" onRequestClose={() => setCreateSheet(false)}>
        <Pressable style={styles.sheetOverlay} onPress={() => setCreateSheet(false)}>
          <SwipeDismissSheet onDismiss={() => setCreateSheet(false)} style={[styles.awardSheet, { alignItems: 'stretch', paddingBottom: 48 }]}>
            <View style={[styles.sheetHandle, { alignSelf: 'center' }]} />

            <View style={{ alignItems: 'center', marginBottom: 20 }}>
              <IconColorPicker
                compact
                icon={createIcon}
                color={createColor}
                onChangeIcon={setCreateIcon}
                onChangeColor={setCreateColor}
              />
            </View>

            <Text style={styles.editLabel}>Title</Text>
            <TextInput
              style={styles.editInput}
              value={createTitle}
              onChangeText={setCreateTitle}
              placeholder="Task title"
              placeholderTextColor="#475569"
              returnKeyType="next"
            />

            <Text style={[styles.editLabel, { marginTop: 14 }]}>Description (optional)</Text>
            <TextInput
              style={[styles.editInput, { minHeight: 60, textAlignVertical: 'top' }]}
              value={createDescription}
              onChangeText={setCreateDescription}
              placeholder="Short description..."
              placeholderTextColor="#475569"
              multiline
              returnKeyType="done"
            />

            <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: 10, marginTop: 14 }}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.editLabel, { marginBottom: 8 }]}>Stars</Text>
                <View style={[styles.editStarRow, { marginBottom: 0 }]}>
                  <TouchableOpacity style={styles.awardStepBtn} onPress={() => setCreateStars(s => String(Math.max(0, (parseInt(s, 10) || 0) - 1)))} activeOpacity={0.7}>
                    <Text style={styles.awardStepBtnText}>−</Text>
                  </TouchableOpacity>
                  <View style={styles.editStarInputWrap}>
                    <Star size={15} color="#f59e0b" fill="#f59e0b" />
                    <TextInput
                      style={styles.awardStarInput}
                      value={createStars}
                      onChangeText={v => setCreateStars(v.replace(/[^0-9]/g, ''))}
                      keyboardType="number-pad"
                      selectTextOnFocus
                    />
                  </View>
                  <TouchableOpacity style={styles.awardStepBtn} onPress={() => setCreateStars(s => String((parseInt(s, 10) || 0) + 1))} activeOpacity={0.7}>
                    <Text style={styles.awardStepBtnText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={{ width: 120 }}>
                <Text style={[styles.editLabel, { marginBottom: 8 }]}>Schedule</Text>
                <ResetDropdown value={createResetMode} onChange={setCreateResetMode} />
              </View>
            </View>

            <TouchableOpacity
              style={[styles.awardConfirmBtn, { marginTop: 24, backgroundColor: COLORS.blue }, (!createTitle.trim() || createSaving) && { opacity: 0.5 }]}
              onPress={saveCreate}
              disabled={!createTitle.trim() || createSaving}
              activeOpacity={0.85}
            >
              {createSaving
                ? <ActivityIndicator color={COLORS.white} size={18} />
                : <><Plus size={18} color={COLORS.white} strokeWidth={2.5} /><Text style={[styles.awardConfirmText, { color: COLORS.white }]}>Add Task</Text></>
              }
            </TouchableOpacity>

            <TouchableOpacity style={styles.awardCancelBtn} onPress={() => setCreateSheet(false)}>
              <Text style={styles.awardCancelText}>Cancel</Text>
            </TouchableOpacity>
          </SwipeDismissSheet>
        </Pressable>
      </Modal>

      {/* Create Reward sheet */}
      <Modal transparent visible={createRewardSheet} animationType="slide" onRequestClose={() => setCreateRewardSheet(false)}>
        <Pressable style={styles.sheetOverlay} onPress={() => setCreateRewardSheet(false)}>
          <SwipeDismissSheet onDismiss={() => setCreateRewardSheet(false)} style={[styles.awardSheet, { alignItems: 'stretch', paddingBottom: 48 }]}>
            <View style={[styles.sheetHandle, { alignSelf: 'center' }]} />

            <View style={{ alignItems: 'center', marginBottom: 20 }}>
              <IconColorPicker
                compact
                icon={createRewardIcon}
                color={createRewardColor}
                onChangeIcon={setCreateRewardIcon}
                onChangeColor={setCreateRewardColor}
              />
            </View>

            <Text style={styles.editLabel}>Title</Text>
            <TextInput
              style={styles.editInput}
              placeholder="e.g. Pizza night, Movie time…"
              placeholderTextColor={COLORS.lightMuted}
              value={createRewardTitle}
              onChangeText={setCreateRewardTitle}
              maxLength={60}
            />

            <Text style={[styles.editLabel, { marginTop: 14 }]}>Description (optional)</Text>
            <TextInput
              style={[styles.editInput, { minHeight: 60, textAlignVertical: 'top' }]}
              placeholder="Short description…"
              placeholderTextColor={COLORS.lightMuted}
              value={createRewardDescription}
              onChangeText={setCreateRewardDescription}
              multiline
              returnKeyType="done"
            />

            <Text style={[styles.editLabel, { marginTop: 14 }]}>Star Cost</Text>
            <View style={[styles.editStarRow, { marginBottom: 0 }]}>
              <TouchableOpacity style={styles.awardStepBtn} onPress={() => setCreateRewardStars(s => String(Math.max(0, (parseInt(s, 10) || 0) - 1)))} activeOpacity={0.7}>
                <Text style={styles.awardStepBtnText}>−</Text>
              </TouchableOpacity>
              <View style={styles.editStarInputWrap}>
                <Star size={15} color="#f59e0b" fill="#f59e0b" />
                <TextInput
                  style={styles.awardStarInput}
                  value={createRewardStars}
                  onChangeText={v => setCreateRewardStars(v.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  selectTextOnFocus
                />
              </View>
              <TouchableOpacity style={styles.awardStepBtn} onPress={() => setCreateRewardStars(s => String((parseInt(s, 10) || 0) + 1))} activeOpacity={0.7}>
                <Text style={styles.awardStepBtnText}>+</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.awardConfirmBtn, { marginTop: 24, backgroundColor: COLORS.yellow }, (!createRewardTitle.trim() || createRewardSaving) && { opacity: 0.5 }]}
              onPress={saveCreateReward}
              disabled={!createRewardTitle.trim() || createRewardSaving}
              activeOpacity={0.85}
            >
              {createRewardSaving
                ? <ActivityIndicator color="#000" size={18} />
                : <><Gift size={18} color="#000" strokeWidth={2.5} /><Text style={[styles.awardConfirmText, { color: '#000' }]}>Add Reward</Text></>
              }
            </TouchableOpacity>

            <TouchableOpacity style={styles.awardCancelBtn} onPress={() => setCreateRewardSheet(false)}>
              <Text style={styles.awardCancelText}>Cancel</Text>
            </TouchableOpacity>
          </SwipeDismissSheet>
        </Pressable>
      </Modal>

      {/* Edit profile sheet */}
      <Modal transparent visible={editProfileSheet} animationType="slide" onRequestClose={() => setEditProfileSheet(false)}>
        <Pressable style={styles.sheetOverlay} onPress={() => setEditProfileSheet(false)}>
          <SwipeDismissSheet onDismiss={() => setEditProfileSheet(false)} style={[styles.awardSheet, { alignItems: 'stretch', paddingBottom: 48 }]}>
            <View style={[styles.sheetHandle, { alignSelf: 'center' }]} />

            <View style={{ alignItems: 'center', marginBottom: 20 }}>
              {editProfileAvatar ? (
                <Image source={{ uri: editProfileAvatar }} style={epStyles.avatarPreview} />
              ) : (
                <View style={epStyles.avatarFallback}>
                  <Text style={epStyles.avatarFallbackText}>{(editProfileDisplayName || editProfileFirstName || child?.child_name || '?').charAt(0).toUpperCase()}</Text>
                </View>
              )}
              <Text style={[styles.sheetTitle, { textAlign: 'center', fontSize: 20, marginTop: 10, marginBottom: 0 }]}>Edit Profile</Text>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.editLabel}>First Name</Text>
              <TextInput
                style={styles.editInput}
                value={editProfileFirstName}
                onChangeText={setEditProfileFirstName}
                placeholder="First name"
                placeholderTextColor="#475569"
                returnKeyType="next"
                autoCapitalize="words"
              />

              <Text style={[styles.editLabel, { marginTop: 14 }]}>Last Name</Text>
              <TextInput
                style={styles.editInput}
                value={editProfileLastName}
                onChangeText={setEditProfileLastName}
                placeholder="Last name"
                placeholderTextColor="#475569"
                returnKeyType="next"
                autoCapitalize="words"
              />

              <Text style={[styles.editLabel, { marginTop: 14 }]}>Display Name (optional)</Text>
              <TextInput
                style={styles.editInput}
                value={editProfileDisplayName}
                onChangeText={setEditProfileDisplayName}
                placeholder="Nickname shown in app"
                placeholderTextColor="#475569"
                returnKeyType="next"
                autoCapitalize="words"
              />

              <Text style={[styles.editLabel, { marginTop: 14 }]}>Date of Birth</Text>
              <TextInput
                style={styles.editInput}
                value={editProfileDob}
                onChangeText={setEditProfileDob}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#475569"
                returnKeyType="next"
                keyboardType="numbers-and-punctuation"
              />

              <Text style={[styles.editLabel, { marginTop: 14 }]}>Avatar URL (optional)</Text>
              <TextInput
                style={styles.editInput}
                value={editProfileAvatar}
                onChangeText={setEditProfileAvatar}
                placeholder="https://..."
                placeholderTextColor="#475569"
                returnKeyType="done"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />

              {editProfileError ? (
                <Text style={epStyles.errorText}>{editProfileError}</Text>
              ) : null}

              <TouchableOpacity
                style={[styles.awardConfirmBtn, { marginTop: 24, backgroundColor: COLORS.blue }, editProfileSaving && { opacity: 0.5 }]}
                onPress={saveEditProfile}
                disabled={editProfileSaving}
                activeOpacity={0.85}
              >
                {editProfileSaving
                  ? <ActivityIndicator color={COLORS.white} size={18} />
                  : <><Check size={18} color={COLORS.white} strokeWidth={2.5} /><Text style={[styles.awardConfirmText, { color: COLORS.white }]}>Save Changes</Text></>
                }
              </TouchableOpacity>

              <TouchableOpacity style={styles.awardCancelBtn} onPress={() => setEditProfileSheet(false)}>
                <Text style={styles.awardCancelText}>Cancel</Text>
              </TouchableOpacity>
            </ScrollView>
          </SwipeDismissSheet>
        </Pressable>
      </Modal>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        onScroll={(event) => reportScroll(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor="#60a5fa" />}
      >
        <LinearGradient colors={[COLORS.white, COLORS.blueSoft]} style={styles.profileCard}>
          <View style={styles.profileIdentityRow}>
            {child.avatar_url ? (
              <Image source={{ uri: child.avatar_url }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarFallbackText}>{name.charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <View style={styles.profileInfo}>
              <Text style={styles.profileName} numberOfLines={1} adjustsFontSizeToFit>{name}</Text>
              {child.family_role === 'spouse_partner' ? (
                <View style={[styles.levelChip, styles.partnerChip]}>
                  <Text style={[styles.levelChipText, styles.partnerChipText]}>Partner</Text>
                </View>
              ) : levelName ? (
                <View style={styles.levelChip}>
                  <View style={styles.levelDot} />
                  <Text style={styles.levelChipText}>{levelName}</Text>
                </View>
              ) : null}
              {child.date_of_birth && (
                <Text style={styles.profileAge}>
                  {calcAge(child.date_of_birth) != null ? `Age ${calcAge(child.date_of_birth)}` : ''}
                </Text>
              )}
            </View>
            {child.family_role !== 'spouse_partner' && (
              <View style={styles.starsBadge}>
                <Star size={13} color="#fbbf24" fill="#fbbf24" />
                <Text style={styles.starsBadgeText}>{child.stars_balance ?? 0}</Text>
              </View>
            )}
          </View>
        </LinearGradient>

        {child.family_role !== 'spouse_partner' && (
          <View style={styles.tabsCard}>


            {shownTab === 'Tasks' && (
              <View>
                <View style={styles.taskToolbar}>
                  <TouchableOpacity style={styles.toolbarBtn} onPress={openCreateSheet} activeOpacity={0.7}>
                    <Plus size={15} color={COLORS.accent} />
                    <Text style={styles.toolbarBtnText}>Add Task</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.toolbarBtn, styles.bonusBtn]} onPress={() => openAwardModal(null)} activeOpacity={0.7}>
                    <Sparkles size={15} color="#f59e0b" />
                    <Text style={[styles.toolbarBtnText, { color: COLORS.yellow }]}>Bonus Stars</Text>
                  </TouchableOpacity>
                </View>
                {tasks.length === 0 && <Text style={styles.emptyMsg}>No tasks assigned yet.</Text>}
                {[...tasks].sort((a, b) => {
                  const aPending = latestActiveCompletion(a.id)?.status === 'pending' ? 0 : 1;
                  const bPending = latestActiveCompletion(b.id)?.status === 'pending' ? 0 : 1;
                  return aPending - bPending;
                }).map((task, idx) => {
                  const completion = latestActiveCompletion(task.id);
                  const isPending = completion?.status === 'pending';
                  const isApproved = completion?.status === 'approved';
                  const busyAward = actionLoading === 'award-' + task.id;
                  return (
                    <View key={task.id} style={[styles.taskRow, idx > 0 && styles.taskRowBorder, isPending && styles.taskRowPending]}>
                      <TaskIcon name={task.icon} color={task.color} />
                      <View style={styles.taskMeta}>
                        <Text style={styles.taskTitle} numberOfLines={1}>{task.title}</Text>
                        <View style={styles.starRow}>
                          <Star size={10} color="#fbbf24" fill="#fbbf24" />
                          <Text style={styles.taskStars}>{task.star_reward ?? 0} star{(task.star_reward ?? 0) !== 1 ? 's' : ''}</Text>
                        </View>
                      </View>
                      {isPending ? (
                        <>
                          <TouchableOpacity style={[styles.compactBtn, styles.rejectBtn]} onPress={() => rejectCompletion(completion!.id)} disabled={actionLoading === completion!.id}>
                            <CircleX size={13} color="#f87171" />
                            <Text style={styles.rejectBtnText}>Reject</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[styles.compactBtn, styles.approveBtn]} onPress={() => approveCompletion(completion!.id)} disabled={actionLoading === completion!.id}>
                            {actionLoading === completion!.id ? <ActivityIndicator size={12} color={COLORS.white} /> : <CircleCheck size={13} color={COLORS.white} />}
                            <Text style={styles.approveBtnText}>Approve</Text>
                          </TouchableOpacity>
                        </>
                      ) : isApproved ? (
                        <View style={[styles.compactBtn, styles.doneBtn]}>
                          <CircleCheck size={13} color="#4ade80" />
                          <Text style={styles.doneBtnText}>Done</Text>
                        </View>
                      ) : (
                        <TouchableOpacity style={[styles.compactBtn, styles.awardBtn]} onPress={() => openAwardModal(task)} disabled={busyAward}>
                          {busyAward ? <ActivityIndicator size={12} color="#1a0f00" /> : <Star size={13} color="#1a0f00" fill="#1a0f00" />}
                          <Text style={styles.awardBtnText}>Award</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity style={styles.dotsBtn} onPress={() => openMenu(task.id, 'task')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <MoreVertical size={17} color="#475569" />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </View>
            )}

            {shownTab === 'Activity' && (
              <View>
                {activityCompletions.length === 0 && <Text style={styles.emptyMsg}>No activity yet.</Text>}
                {activityCompletions.slice(0, activityLimit).map((c, idx) => {
                  const task = tasks.find(t => t.id === c.task_id);
                  const date = new Date(c.created_at);
                  const label = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
                  const isApproved = c.status === 'approved';
                  const isPending = c.status === 'pending';
                  return (
                    <View key={c.id} style={[styles.activityRow, idx > 0 && styles.taskRowBorder]}>
                      <View style={[styles.activityDot, isApproved ? styles.activityDotApproved : isPending ? styles.activityDotPending : styles.activityDotRejected]} />
                      <View style={styles.taskMeta}>
                        <Text style={styles.taskTitle} numberOfLines={1}>{task?.title ?? 'Task'}</Text>
                        <Text style={styles.activityTime}>{label} at {time}</Text>
                        {c.note ? <Text style={styles.activityNote} numberOfLines={2}>{c.note}</Text> : null}
                      </View>
                      <View style={[styles.statusPill, isApproved ? styles.statusApproved : isPending ? styles.statusPending : styles.statusRedeemed]}>
                        <Text style={[styles.statusPillText, isApproved ? styles.statusApprovedText : isPending ? styles.statusPendingText : styles.statusRedeemedText]}>
                          {isApproved ? `+${c.stars_earned} ★` : isPending ? 'Pending' : 'Rejected'}
                        </Text>
                      </View>
                    </View>
                  );
                })}
                {completions.length > activityLimit && (
                  <TouchableOpacity style={styles.loadMoreBtn} onPress={() => setActivityLimit(n => n + 10)} activeOpacity={0.7}>
                    <Text style={styles.loadMoreText}>Load more ({completions.length - activityLimit} remaining)</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {shownTab === 'Rewards' && (
              <View>
                <TouchableOpacity style={[styles.toolbarBtn, styles.toolbarBtnFull]} onPress={openCreateRewardSheet} activeOpacity={0.7}>
                  <Plus size={15} color="#f59e0b" />
                  <Text style={[styles.toolbarBtnText, { color: COLORS.yellow }]}>Add Reward</Text>
                </TouchableOpacity>
                {rewards.length === 0 && <Text style={styles.emptyMsg}>No rewards assigned yet.</Text>}
                {rewards.map((reward, idx) => {
                  const cost = reward.star_cost ?? 0;
                  const balance = child?.stars_balance ?? 0;
                  const canAfford = balance >= cost;
                  const progress = cost > 0 ? Math.min(balance / cost, 1) : 1;
                  const moreNeeded = Math.max(cost - balance, 0);
                  return (
                    <View key={reward.id} style={[styles.rewardCard, idx > 0 && styles.taskRowBorder]}>
                      <View style={styles.rewardCardTop}>
                        {reward.image_url ? (
                          <Image source={{ uri: reward.image_url }} style={styles.rewardThumb} />
                        ) : (
                          <TaskIcon name={reward.icon} color={reward.color} />
                        )}
                        <View style={styles.taskMeta}>
                          <Text style={styles.taskTitle} numberOfLines={1}>{reward.title}</Text>
                          <View style={styles.starRow}>
                            <Star size={10} color="#fbbf24" fill="#fbbf24" />
                            <Text style={styles.taskStars}>{cost} stars</Text>
                          </View>
                        </View>
                        <TouchableOpacity style={styles.dotsBtn} onPress={() => openMenu(reward.id, 'reward')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                          <MoreVertical size={17} color="#475569" />
                        </TouchableOpacity>
                      </View>
                      {reward.status === 'redeemed' ? (
                        <View style={[styles.statusPill, styles.statusRedeemed, { alignSelf: 'flex-start', marginTop: 8 }]}>
                          <Text style={[styles.statusPillText, styles.statusRedeemedText]}>Redeemed</Text>
                        </View>
                      ) : (() => {
                        const redemptionId = pendingRedemptions[reward.id];
                        const approvingBusy = actionLoading === 'approve-redemption-' + redemptionId;
                        const rejectingBusy = actionLoading === 'reject-redemption-' + redemptionId;
                        return (
                          <>
                            <View style={styles.rewardProgressRow}>
                              <Text style={styles.rewardProgressLabel}>
                                {redemptionId ? `${name} requested this!` : canAfford ? 'Ready to redeem!' : `${moreNeeded} more star${moreNeeded !== 1 ? 's' : ''} needed`}
                              </Text>
                              <Text style={styles.rewardProgressFraction}>{balance} / {cost}</Text>
                            </View>
                            <View style={styles.rewardProgressTrack}>
                              <View style={[styles.rewardProgressFill, { width: `${progress * 100}%` as any }]} />
                            </View>
                            {redemptionId ? (
                              <View style={styles.redemptionActionRow}>
                                <TouchableOpacity
                                  style={[styles.redemptionBtn, styles.redemptionRejectBtn]}
                                  onPress={() => rejectRedemption(redemptionId)}
                                  disabled={approvingBusy || rejectingBusy}
                                >
                                  {rejectingBusy ? <ActivityIndicator size={13} color="#f87171" /> : <CircleX size={13} color="#f87171" />}
                                  <Text style={styles.redemptionRejectText}>Decline</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={[styles.redemptionBtn, styles.redemptionApproveBtn]}
                                  onPress={() => approveRedemption(redemptionId, reward)}
                                  disabled={approvingBusy || rejectingBusy}
                                >
                                  {approvingBusy ? <ActivityIndicator size={13} color={COLORS.white} /> : <CircleCheck size={13} color={COLORS.white} />}
                                  <Text style={styles.redemptionApproveText}>Approve</Text>
                                </TouchableOpacity>
                              </View>
                            ) : (
                              <View style={[styles.redeemFullBtn, styles.redeemFullBtnLocked]}>
                                <Lock size={13} color="#475569" />
                                <Text style={[styles.redeemFullBtnText, styles.redeemFullBtnLockedText]}>
                                  {canAfford ? 'Waiting for request' : 'Locked'}
                                </Text>
                              </View>
                            )}
                          </>
                        );
                      })()}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </>
  );
}

// ─── Root screen ──────────────────────────────────────────────────────────────

export default function DetailScreen() {
  const { id, kind, section } = useLocalSearchParams<{ id: string; kind: string; section?: string }>();
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const { activeProfile, enterChildView } = useProfile();
  // Co-owners have no profiles row of their own; fall back to the active workspace profile
  const workingProfile = activeProfile ?? profile;
  const [contact, setContact] = useState<Contact | null>(null);
  const [contactLoading, setContactLoading] = useState(kind === 'contact');

  useEffect(() => {
    if (kind === 'contact' && id && workingProfile) {
      supabase
        .from('contacts')
        .select('id, name, type, group_name, email, phone, color, status, notes, address, company_name, website, tags')
        .eq('id', id)
        .eq('profile_id', workingProfile.id)
        .maybeSingle()
        .then(({ data }) => {
          setContact(data);
          setContactLoading(false);
        });
    } else if (kind === 'contact') {
      setContactLoading(false);
    }
  }, [id, kind, workingProfile]);

  const isContact = kind === 'contact';

  if (isContact && contactLoading) {
    return <View style={styles.loadingCenter}><ActivityIndicator color={COLORS.accent} size="large" /></View>;
  }

  if (isContact && !contact) {
    return (
      <View style={styles.safe}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 10) + 6 }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={20} color="#f1f5f9" />
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
        </View>
        <View style={styles.loadingCenter}>
          <Text style={styles.errorText}>Contact not found.</Text>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtnAlt}>
            <Text style={styles.backBtnAltText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const accountName = profile?.display_name ?? 'Your Profile';
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  return (
    <View style={styles.safe}>
      {isContact ? (
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 10) + 6 }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={20} color="#f1f5f9" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{contact?.name ?? ''}</Text>
          <View style={{ width: 36 }} />
        </View>
      ) : (
        <View style={[styles.accountHeader, { paddingTop: Math.max(insets.top, 10) + 6 }]}>
          <View style={styles.headerLeft}>
            <TouchableOpacity
              style={styles.headerIconButton}
              onPress={() => setProfileMenuOpen(true)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Open profile menu"
            >
              <Menu size={18} color={COLORS.text} strokeWidth={2} />
            </TouchableOpacity>
            <View>
              <Text style={styles.brandTop}>FIRST</Text>
              <Text style={styles.brandBottom}>SAVVY</Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.viewAsChildHeaderBtn}
              onPress={() => enterChildView({ id, kind: 'child', label: 'Child view', avatarUrl: null, childId: id })}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="View as child"
            >
              <Text style={styles.viewAsChildHeaderText}>View as Child</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.headerIconButton} onPress={() => router.push('/(tabs)/kids')} activeOpacity={0.8}>
              <Bell size={18} color={COLORS.text} strokeWidth={1.8} />
            </TouchableOpacity>
            <ProfileSwitcher activeName={accountName} />
          </View>
        </View>
      )}

      {isContact && contact ? (
        <ContactDetail contact={contact} />
      ) : (
        workingProfile && id ? (
          <ChildDetail
            childId={id}
            profile={workingProfile}
            section={section === 'rewards' || section === 'activity' || section === 'tasks' ? section : null}
            menuOpen={profileMenuOpen}
            onMenuOpenChange={setProfileMenuOpen}
          />
        ) : (
          <View style={styles.loadingCenter}>
            {profile ? null : <ActivityIndicator color={COLORS.accent} size="large" />}
          </View>
        )
      )}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  loadingCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  errorText: { fontFamily: 'Inter-Regular', fontSize: 16, color: COLORS.muted, marginBottom: 16 },
  backBtnAlt: { backgroundColor: COLORS.white, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
  backBtnAltText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.blue },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
  },
  accountHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 10, backgroundColor: COLORS.background,
  },
  brandTop: { fontFamily: 'Inter-Light', fontSize: 9, letterSpacing: 2, color: COLORS.lightMuted },
  brandBottom: { fontFamily: 'Nunito-ExtraBold', fontSize: 16, lineHeight: 19, letterSpacing: 1, color: COLORS.text },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  viewAsChildHeaderBtn: { paddingHorizontal: 2, paddingVertical: 8 },
  viewAsChildHeaderText: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.accent },
  headerIconButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border },
  backBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: COLORS.white, justifyContent: 'center', alignItems: 'center',
  },
  headerTitle: { fontFamily: 'Nunito-Bold', fontSize: 20, color: COLORS.text },
  scroll: { flex: 1 },
  content: { padding: 16, paddingTop: 12, paddingBottom: 48 },

  profileCard: {
    borderRadius: 20, padding: 16,
    marginBottom: 12, borderWidth: 1, borderColor: COLORS.blueSoft,
    shadowColor: '#49657a', shadowOpacity: 0.08, shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  profileIdentityRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  profileInfo: { flex: 1, minWidth: 0, gap: 5 },
  starsBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: '#fff7da', paddingHorizontal: 11, paddingVertical: 7,
    borderRadius: 14, borderWidth: 1, borderColor: '#f4d05c',
  },
  starsBadgeText: { fontFamily: 'Nunito-Bold', fontSize: 15, color: '#8a5b00' },
  avatarImg: {
    width: 56, height: 56, borderRadius: 28,
    borderWidth: 2, borderColor: COLORS.blue,
  },
  avatarCircle: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: COLORS.blue, justifyContent: 'center', alignItems: 'center',
  },
  avatarFallbackText: { fontFamily: 'Nunito-ExtraBold', fontSize: 22, color: COLORS.white },
  profileName: { fontFamily: 'Nunito-ExtraBold', fontSize: 20, color: COLORS.text },
  profileMeta: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  levelChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
  },
  levelChipText: { fontFamily: 'Inter-Medium', fontSize: 13, color: COLORS.muted },
  levelDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22c55e' },
  partnerChip: {},
  partnerChipText: { color: COLORS.muted },
  groupChip: {
    backgroundColor: COLORS.blueSoft, paddingHorizontal: 12, paddingVertical: 4,
    borderRadius: 20, borderWidth: 1, borderColor: COLORS.accent,
  },
  groupChipText: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: '#93c5fd' },
  ageText: { fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.muted },

  tabsCard: {
    backgroundColor: COLORS.white, borderRadius: 16,
    borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden',
  },
  tabBar: {
    flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: COLORS.border,
    position: 'relative',
  },
  tabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabLabel: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.lightMuted },
  tabLabelActive: { color: COLORS.blue },
  tabUnderline: {
    position: 'absolute', bottom: 0, height: 2,
    backgroundColor: COLORS.blue, borderRadius: 2,
  },
  emptyMsg: {
    fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.lightMuted,
    textAlign: 'center', paddingVertical: 24,
  },

  taskRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 11, gap: 10,
  },
  taskRowBorder: { borderTopWidth: 1, borderTopColor: COLORS.background },
  taskRowPending: { borderLeftWidth: 3, borderLeftColor: COLORS.yellow, paddingLeft: 11 },
  taskIconWrap: {
    width: 36, height: 36, borderRadius: 10,
    justifyContent: 'center', alignItems: 'center', flexShrink: 0,
  },
  taskMeta: { flex: 1, minWidth: 0 },
  taskTitle: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.text, marginBottom: 2 },
  starRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  taskStars: { fontFamily: 'Inter-Regular', fontSize: 11, color: '#92400e' },

  compactBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, flexShrink: 0,
  },
  rejectBtn: { backgroundColor: '#2d0a0a', borderWidth: 1, borderColor: '#7f1d1d' },
  rejectBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.red },
  approveBtn: { backgroundColor: '#166534' },
  approveBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.white },
  awardBtn: {
    backgroundColor: '#FACC15',
    borderWidth: 0,
    shadowColor: '#FACC15',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 8,
    elevation: 6,
  },
  awardBtnText: { fontFamily: 'Inter-Bold', fontSize: 12, color: '#1a0f00' },
  doneBtn: { backgroundColor: '#052e16', borderWidth: 1, borderColor: '#166534' },
  doneBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: '#4ade80' },

  rewardCard: { paddingHorizontal: 14, paddingVertical: 12 },
  rewardThumb: { width: 36, height: 36, borderRadius: 8, flexShrink: 0 },
  rewardCardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rewardProgressRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 10, marginBottom: 4,
  },
  rewardProgressLabel: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.muted },
  rewardProgressFraction: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.muted },
  rewardProgressTrack: { height: 6, borderRadius: 3, backgroundColor: COLORS.white, overflow: 'hidden', marginBottom: 10 },
  rewardProgressFill: { height: '100%', borderRadius: 3, backgroundColor: COLORS.accent },
  redeemFullBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 8, borderRadius: 8, backgroundColor: '#1d4ed8',
  },
  redeemFullBtnLocked: { backgroundColor: COLORS.white },
  redeemFullBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.white },
  redeemFullBtnLockedText: { color: COLORS.lightMuted },

  dotsBtn: { width: 28, height: 28, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 7, flexShrink: 0 },
  statusPillText: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  statusRedeemed: { backgroundColor: '#052e16' },
  statusRedeemedText: { color: '#4ade80' },
  menuOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
  menuPopover: {
    backgroundColor: COLORS.white, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, width: 160, overflow: 'hidden',
  },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 13, paddingHorizontal: 16 },
  menuItemText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.text },
  menuDivider: { height: 1, backgroundColor: COLORS.border },

  activityRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 12, gap: 12,
  },
  activityDot: { width: 10, height: 10, borderRadius: 5, flexShrink: 0 },
  activityDotApproved: { backgroundColor: '#4ade80' },
  activityDotPending: { backgroundColor: '#fbbf24' },
  activityDotRejected: { backgroundColor: COLORS.red },
  activityTime: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.muted, marginTop: 2 },
  activityNote: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.muted, marginTop: 4, fontStyle: 'italic' },
  loadMoreBtn: {
    marginHorizontal: 14, marginVertical: 12, paddingVertical: 10,
    borderRadius: 10, backgroundColor: COLORS.background,
    borderWidth: 1, borderColor: COLORS.border, alignItems: 'center',
  },
  loadMoreText: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.blue },
  statusApproved: { backgroundColor: '#052e16' },
  statusApprovedText: { color: '#4ade80' },
  statusPending: { backgroundColor: '#1c1a0e' },
  statusPendingText: { color: '#fbbf24' },

  // Contact detail styles
  quickActions: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  quickAction: {
    flex: 1, alignItems: 'center', gap: 8,
    backgroundColor: COLORS.white, borderRadius: 14, paddingVertical: 16,
    borderWidth: 1, borderColor: COLORS.border,
  },
  quickActionIcon: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center',
  },
  quickActionLabel: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.muted },
  card: {
    backgroundColor: COLORS.white, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border,
    padding: 16, marginBottom: 12,
  },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 12 },
  cardSectionTitle: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  infoRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 10, borderTopWidth: 1, borderTopColor: COLORS.background,
  },
  infoIcon: { width: 32, alignItems: 'center' },
  infoText: { flex: 1 },
  infoLabel: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.lightMuted, marginBottom: 2 },
  infoValue: { fontFamily: 'Inter-Medium', fontSize: 14, color: COLORS.text },
  infoValueLink: { color: COLORS.blue },
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: {
    backgroundColor: COLORS.background, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5,
    borderWidth: 1, borderColor: COLORS.border,
  },
  tagText: { fontFamily: 'Inter-Medium', fontSize: 13, color: COLORS.muted },
  notesText: { fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.muted, lineHeight: 22 },

  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  awardSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: 24, paddingBottom: 40,
    alignItems: 'center',
    borderWidth: 1, borderColor: COLORS.white,
  },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.border, marginBottom: 20 },
  awardSheetIcon: {
    width: 80, height: 80, borderRadius: 24,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1.5, marginBottom: 16,
  },
  sheetTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: 24, color: COLORS.text, textAlign: 'center' },
  awardStarRow: { flexDirection: 'row', alignItems: 'center', gap: 12, justifyContent: 'center', marginTop: 20, marginBottom: 24 },
  awardStarInputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: COLORS.input, borderWidth: 1, borderColor: '#f59e0b40',
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8,
  },
  awardStepBtn: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border,
    justifyContent: 'center', alignItems: 'center',
  },
  awardStepBtnText: { fontFamily: 'Nunito-Bold', fontSize: 24, color: COLORS.text, lineHeight: 28 },
  awardStarInput: {
    fontFamily: 'Nunito-ExtraBold', fontSize: 28, color: COLORS.yellow,
    textAlign: 'center', width: 48,
  },
  awardNoteInput: {
    width: '100%', backgroundColor: COLORS.input, borderWidth: 1, borderColor: COLORS.blueSoft,
    borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10,
    fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.text,
    marginBottom: 20,
  },
  awardConfirmBtn: {
    width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: 16, borderRadius: 16,
    backgroundColor: COLORS.yellow, marginBottom: 12,
  },
  awardConfirmText: { fontFamily: 'Nunito-ExtraBold', fontSize: 18, color: '#000' },
  awardCancelBtn: { paddingVertical: 10, alignSelf: 'center' },
  awardCancelText: { fontFamily: 'Inter-SemiBold', fontSize: 15, color: COLORS.lightMuted },

  editLabel: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.muted, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 },
  editInput: {
    backgroundColor: COLORS.input, borderWidth: 1, borderColor: COLORS.blueSoft,
    borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10,
    fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.text,
    marginBottom: 16,
  },
  editStarRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  editStarInputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: COLORS.input, borderWidth: 1, borderColor: '#f59e0b40',
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 6,
  },
  toolbarBtn: {
    flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderRadius: 12,
    backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.blueSoft,
  },
  toolbarBtnFull: { marginHorizontal: 14, marginTop: 12, marginBottom: 4 },
  toolbarBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.blue },
  taskToolbar: {
    flexDirection: 'row', gap: 8,
    marginHorizontal: 14, marginTop: 12, marginBottom: 4,
  },
  bonusBtn: {
    borderColor: '#78350f',
  },
  redemptionActionRow: {
    flexDirection: 'row', gap: 8, marginTop: 10,
  },
  redemptionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 10, borderRadius: 12, borderWidth: 1,
  },
  redemptionRejectBtn: { backgroundColor: '#1a0808', borderColor: '#f8717130' },
  redemptionRejectText: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.red },
  redemptionApproveBtn: { backgroundColor: '#052e16', borderColor: '#22c55e50' },
  redemptionApproveText: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: '#4ade80' },
  profileAge: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.lightMuted },
});

const epStyles = StyleSheet.create({
  avatarPreview: {
    width: 80, height: 80, borderRadius: 40,
    borderWidth: 2, borderColor: COLORS.blue, marginBottom: 4,
  },
  avatarFallback: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: COLORS.blue, justifyContent: 'center', alignItems: 'center', marginBottom: 4,
  },
  avatarFallbackText: { fontFamily: 'Nunito-ExtraBold', fontSize: 32, color: COLORS.white },
  errorText: {
    fontFamily: 'Inter-SemiBold', fontSize: 13, color: COLORS.red,
    textAlign: 'center', marginTop: 8, marginBottom: 4,
  },
});
