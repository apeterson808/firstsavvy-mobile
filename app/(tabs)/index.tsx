import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-worklets';
import {
  Briefcase,
  CalendarDays,
  Car,
  CarFront,
  Check,
  Circle as CircleIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flag,
  Gift,
  HeartPulse,
  Home,
  Landmark,
  Laptop,
  Monitor,
  Package,
  Phone,
  Pizza,
  Plane,
  Plus,
  Salad,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Split,
  StickyNote,
  TrendingUp,
  Tag,
  Target,
  Utensils,
  Wallet,
  X,
  Zap,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useProfile } from '@/context/ProfileContext';
import { HouseholdHeader } from '@/components/shell/HouseholdHeader';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { supabase } from '@/lib/supabase';
import { cachedQuery } from '@/lib/dataCache';
import { COLORS } from '@/lib/theme';
import {
  buildHistory,
  buildProjection,
  changeFromLastMonth,
  CHART_BLUE,
  CHART_BLUE_FILL,
  CHART_GREEN,
  CHART_GREEN_FILL,
  historyStartKey,
  NetWorthGraph,
  type AccountLike,
  type SeriesPoint,
  type TxLike,
} from '@/components/dashboard/NetWorthGraph';

interface Account extends AccountLike {
  id: string;
  display_name: string;
  account_type: string;
  class: string | null;
  current_balance: number | string | null;
  include_in_cash_balance: boolean | null;
  color: string | null;
  icon: string | null;
}

interface Transaction extends TxLike {
  id: string;
  description: string;
  amount: number;
  type: string;
  date: string;
  status: string | null;
  bank_account_id: string | null;
  category_account_id: string | null;
  is_transfer_pair: boolean | null;
  is_split: boolean | null;
  notes: string | null;
}

interface Budget {
  id: string;
  name: string;
  accountName: string;
  accountType: string | null;
  allocated: number;
  spent: number;
}

interface SnapshotItem {
  id: string;
  name: string;
  current: number;
  target: number;
  isAverage: boolean;
  isIncome: boolean;
}

interface ChildProfile {
  id: string;
  display_name: string | null;
  child_name: string;
  stars_balance: number;
  avatar_url: string | null;
  family_role: string | null;
}

interface WeekTask {
  id: string;
  title: string;
  due_date: string | null;
  points_value: number;
  status: string;
  assigned_to_child_id: string | null;
}

interface WeekEvent {
  id: string;
  title: string;
  event_date: string;
  start_time: string | null;
  all_day: boolean | null;
}

interface WeekMeal {
  id: string;
  custom_meal_name: string | null;
  meal_type: string;
  scheduled_date: string;
}

interface DayItem {
  id: string;
  kind: 'task' | 'meal' | 'event';
  icon: React.ReactNode;
  name: string;
  meta: string;
}

interface RetirementSettings {
  retirement_age: number | null;
  monthly_savings: number | null;
  monthly_retirement_spending: number | null;
  assumed_growth_rate: number | null;
  spending_style: string | null;
}

type DashboardMode = 'netWorth' | 'spending' | 'income' | 'balance';
type RangeKey = 'MTD' | '30D' | '3M' | '6M' | 'YTD' | '1Y' | 'All';

const RANGE_OPTIONS: RangeKey[] = ['MTD', '30D', '3M', '6M', 'YTD', '1Y', 'All'];

const DIAL_PAST_DAYS = 7;
const DIAL_TOTAL_DAYS = DIAL_PAST_DAYS + 7;

const RANGE_DAYS: Partial<Record<RangeKey, number>> = {
  MTD: new Date().getDate(),
  '30D': 30,
  '3M': 90,
  '6M': 180,
  YTD: Math.max(
    1,
    Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 1).getTime()) / 86400000)
  ),
  '1Y': 365,
};

const SPENDING_STYLE_MULTIPLIER: Record<string, number> = {
  thrifty: 0.7,
  moderate: 1.0,
  spendy: 1.5,
};

const CHART_MODE_ORDER: DashboardMode[] = ['netWorth', 'spending', 'income', 'balance'];

const CHART_MODE_OPTIONS: { key: DashboardMode; label: string }[] = [
  { key: 'netWorth', label: 'Net Worth' },
  { key: 'spending', label: 'Spending' },
  { key: 'income', label: 'Money In/Out' },
  { key: 'balance', label: 'Cash Balance' },
];

function money(value: number, digits = 2): string {
  return `$${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

function initials(name: string): string {
  return name
    .trim()
    .split(' ')
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatTime(value: string): string {
  const [hours, minutes] = value.split(':').map(Number);
  const parsed = new Date();
  parsed.setHours(hours || 0, minutes || 0);
  return parsed.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

const CATEGORY_TINTS = [
  { bg: '#e3f3ed', fg: '#2f7d5f' },
  { bg: '#dcecf5', fg: '#2f6f96' },
  { bg: '#fdf1dc', fg: '#a06a10' },
  { bg: '#fdeaea', fg: '#b04a4e' },
  { bg: '#e8edf2', fg: '#43566b' },
];

function categoryTint(category: Pick<Account, 'display_name' | 'color'>): { bg: string; fg: string } {
  if (category.color) {
    const normalizedColor = category.color.trim();
    if (/^#[0-9a-f]{6}$/i.test(normalizedColor)) return { bg: `${normalizedColor}20`, fg: normalizedColor };
  }
  let hash = 0;
  for (let i = 0; i < category.display_name.length; i += 1) hash = (hash * 31 + category.display_name.charCodeAt(i)) % 9973;
  return CATEGORY_TINTS[hash % CATEGORY_TINTS.length];
}

function getCategoryIcon(iconName: string | null, name: string): typeof CarFront {
  const iconMap: Record<string, typeof CarFront> = {
    Briefcase,
    Car,
    Circle: CircleIcon,
    Gift,
    Laptop,
    Package,
    Phone,
    Pizza,
    Salad,
    ShoppingBag,
    ShoppingCart,
    Sparkles,
    TrendingUp,
    Utensils,
    Wallet,
  };
  if (iconName && iconMap[iconName]) return iconMap[iconName];
  const normalized = name.toLowerCase();
  if (normalized.includes('salary') || normalized.includes('income') || normalized.includes('paycheck') || normalized.includes('business')) return Briefcase;
  if (normalized.includes('grocer') || normalized.includes('food') || normalized.includes('meal')) return Salad;
  if (normalized.includes('dining') || normalized.includes('restaurant') || normalized.includes('coffee')) return Utensils;
  if (normalized.includes('gas') || normalized.includes('car') || normalized.includes('auto') || normalized.includes('insurance')) return CarFront;
  if (normalized.includes('media') || normalized.includes('internet') || normalized.includes('phone')) return Monitor;
  if (normalized.includes('utilit') || normalized.includes('electric') || normalized.includes('water')) return Zap;
  if (normalized.includes('travel') || normalized.includes('flight') || normalized.includes('hotel') || normalized.includes('vacation')) return Plane;
  if (normalized.includes('health') || normalized.includes('medical') || normalized.includes('fitness')) return HeartPulse;
  if (normalized.includes('home') || normalized.includes('rent') || normalized.includes('mortgage')) return Home;
  if (normalized.includes('shop') || normalized.includes('cloth')) return ShoppingBag;
  return Tag;
}

interface PickerTarget {
  kind: 'row' | 'overlay' | 'split';
  transaction: Transaction;
  splitIndex?: number;
}

interface ChartModeBannerProps {
  mode: DashboardMode;
  onChange: (mode: DashboardMode) => void;
}

const MODE_TAB_DIVIDER_COLOR = '#d7dee5';
const MODE_TAB_DIVIDER_WIDTH = 1;

function ChartModeBanner({ mode, onChange }: ChartModeBannerProps) {
  const [tabWidths, setTabWidths] = useState<number[]>([]);
  const [groupX, setGroupX] = useState(0);
  const indicatorX = useSharedValue(0);
  const activeIndex = Math.max(0, CHART_MODE_OPTIONS.findIndex((option) => option.key === mode));

  const activeWidth = tabWidths[activeIndex] ?? 0;
  const indicatorWidth = activeWidth > 0 ? Math.max(activeWidth * 0.55, 30) : 0;

  useEffect(() => {
    if (activeWidth <= 0) return;
    let start = groupX;
    for (let index = 0; index < activeIndex; index += 1) {
      start += (tabWidths[index] ?? 0) + MODE_TAB_DIVIDER_WIDTH;
    }
    indicatorX.value = withTiming(start + (activeWidth - indicatorWidth) / 2, { duration: 220 });
  }, [activeIndex, activeWidth, groupX, indicatorWidth, indicatorX, tabWidths]);

  const indicatorStyle = useAnimatedStyle(() => ({
    width: indicatorWidth,
    transform: [{ translateX: indicatorX.value }],
  }));

  return (
    <View style={styles.modeTabsClip}>
      <Animated.View pointerEvents="none" style={[styles.modeTabIndicator, indicatorStyle]} />
      <View style={styles.modeTabs} onLayout={(event) => setGroupX(event.nativeEvent.layout.x)}>
        {CHART_MODE_OPTIONS.map((option, index) => {
          const isActive = option.key === mode;
          return (
            <Fragment key={option.key}>
              {index > 0 && <View style={styles.modeTabDivider} pointerEvents="none" />}
              <TouchableOpacity
                style={styles.modeTab}
                onLayout={(event) => {
                  const measured = event.nativeEvent.layout.width;
                  setTabWidths((previous) => {
                    if (previous[index] === measured) return previous;
                    const next = [...previous];
                    next[index] = measured;
                    return next;
                  });
                }}
                onPress={() => onChange(option.key)}
                activeOpacity={0.85}
              >
                <Text style={[styles.modeTabText, isActive && styles.modeTabTextActive]} numberOfLines={1}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            </Fragment>
          );
        })}
      </View>
    </View>
  );
}

function SnapshotProgressRow({ item, monthProgress, onPress }: { item: SnapshotItem; monthProgress: number; onPress: () => void }) {
  const ratio = item.target > 0 ? item.current / item.target : 0;
  const fillRatio = Math.min(Math.max(ratio, 0), 1);
  const trackColor = item.isIncome ? '#edf8f1' : '#f4f7f9';
  const fillColor = item.isIncome ? '#cbeed8' : ratio >= 1 ? '#f8dfe2' : item.isAverage ? COLORS.primarySoft : '#dcefe3';
  const targetLabel = item.isAverage ? ' avg' : '';
  const percentLabel = item.target > 0 ? `${Math.round(ratio * 100)}%` : '';

  return (
    <TouchableOpacity style={styles.snapshotRow} onPress={onPress} activeOpacity={0.75}>
      <View style={[styles.snapshotPill, { backgroundColor: trackColor, borderColor: item.isIncome ? '#b9dcc4' : COLORS.border }]}>
        <View pointerEvents="none" style={[styles.snapshotPillFill, { width: `${fillRatio * 100}%` as string, backgroundColor: fillColor }]} />
        <View pointerEvents="none" style={[styles.snapshotMonthMarker, { left: `${Math.min(Math.max(monthProgress, 0), 1) * 100}%` as string }]} />
        <View style={styles.snapshotPillContent}>
          <View style={styles.snapshotLabelRow}>
            <Text style={styles.snapshotName} numberOfLines={1}>{item.name}</Text>
            {percentLabel ? <Text style={styles.snapshotPercent}>{percentLabel}</Text> : null}
          </View>
          <Text style={[styles.snapshotAmount, ratio >= 1 && styles.snapshotAmountOver]}>
            {money(item.current, 0)} <Text style={styles.snapshotTarget}>/ {money(item.target, 0)}{targetLabel}</Text>
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function IncomeBars({ values, width }: { values: { label: string; income: number; spending: number }[]; width: number }) {
  const height = 190;
  const max = Math.max(...values.flatMap((item) => [item.income, item.spending]), 1);
  const groupWidth = width / Math.max(values.length, 1);
  const barWidth = Math.max(4, groupWidth * 0.18);

  return (
    <View style={styles.chartRow}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {[0, 1, 2, 3, 4].map((index) => {
          const y = 8 + index * ((height - 40) / 4);
          return <Rect key={`grid-${index}`} x={0} y={y} width={width} height={0.5} fill="#d3dde8" />;
        })}
        {values.map((item, index) => {
          const x = index * groupWidth + groupWidth * 0.36;
          const incomeHeight = (item.income / max) * (height - 48);
          const spendingHeight = (item.spending / max) * (height - 48);
          return (
            <Rect key={`bar-${item.label}-${index}`} x={x} y={height - 28 - incomeHeight} width={barWidth} height={incomeHeight} rx={2} fill={CHART_GREEN} />
          );
        })}
        {values.map((item, index) => {
          const x = index * groupWidth + groupWidth * 0.36 + barWidth + 5;
          const spendingHeight = (item.spending / max) * (height - 48);
          return (
            <Rect key={`spend-${item.label}-${index}`} x={x} y={height - 28 - spendingHeight} width={barWidth} height={spendingHeight} rx={2} fill="#f59e0b" />
          );
        })}
        {values.map((item, index) =>
          index % 2 === 0 || index === values.length - 1 ? (
            <SvgText key={`label-${item.label}-${index}`} x={index * groupWidth + groupWidth / 2} y={height - 8} textAnchor="middle" fill={COLORS.muted} fontSize={9}>
              {item.label}
            </SvgText>
          ) : null
        )}
      </Svg>
    </View>
  );
}

type WeekDay = {
  key: string;
  date: Date;
  isPast: boolean;
  isToday: boolean;
  tasks: WeekTask[];
  events: WeekEvent[];
  meals: WeekMeal[];
};

interface DaySelectorProps {
  days: WeekDay[];
  selectedDay: number;
  onSelectDay: (index: number) => void;
  onDayChange: () => void;
}

function DaySelector({ days, selectedDay, onSelectDay, onDayChange }: DaySelectorProps) {
  const firstVisibleIndex = Math.min(Math.max(selectedDay - 3, 0), Math.max(days.length - 7, 0));
  const visibleDays = days.slice(firstVisibleIndex, firstVisibleIndex + 7);

  return (
    <View style={styles.dateSelectorRow}>
      {visibleDays.map((day, visibleIndex) => {
        const index = firstVisibleIndex + visibleIndex;
        const isSelected = index === selectedDay;
        return (
          <TouchableOpacity
            key={day.key}
            style={[styles.dateTile, isSelected && styles.dateTileActive]}
            onPress={() => {
              if (isSelected) return;
              onSelectDay(index);
              onDayChange();
            }}
            activeOpacity={0.78}
            accessibilityLabel={day.isToday ? 'Today' : day.date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
          >
            <Text style={[styles.dateTileNumber, isSelected && styles.dateTileNumberActive]}>{day.date.getDate()}</Text>
            <Text style={[styles.dateTileWeekday, isSelected && styles.dateTileWeekdayActive]}>{day.isToday ? 'TODAY' : day.date.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

interface DayDetailsPagerProps {
  days: WeekDay[];
  selectedDay: number;
  itemsByDay: Record<string, DayItem[]>;
  weekError: boolean;
  onSelectDay: (index: number) => void;
  onDayChange: () => void;
  onQuickAdd: (kind: 'task' | 'meal') => void;
}

function DayDetailsPager({ days, selectedDay, itemsByDay, weekError, onSelectDay, onDayChange, onQuickAdd }: DayDetailsPagerProps) {
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const lastPageRef = useRef(selectedDay);
  const initializedRef = useRef(false);
  const [containerWidth, setContainerWidth] = useState(0);
  const fallbackWidth = Math.min(Math.max(useWindowDimensions().width - 68, 280), 720);
  const pageWidth = containerWidth || fallbackWidth;

  useEffect(() => {
    if (containerWidth <= 0) return;
    scrollRef.current?.scrollTo({ x: selectedDay * pageWidth, animated: initializedRef.current });
    lastPageRef.current = selectedDay;
    initializedRef.current = true;
  }, [containerWidth, pageWidth, selectedDay]);

  const updatePage = (offsetX: number, measuredWidth: number): void => {
    const widthForPage = measuredWidth || pageWidth;
    const index = Math.round(offsetX / widthForPage);
    if (index < 0 || index >= days.length || index === lastPageRef.current) return;
    lastPageRef.current = index;
    onSelectDay(index);
    onDayChange();
  };

  return (
    <View style={styles.dayPagerViewport} onLayout={(event) => setContainerWidth(event.nativeEvent.layout.width)}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        nestedScrollEnabled
        style={{ width: pageWidth }}
        onMomentumScrollEnd={(event) => updatePage(event.nativeEvent.contentOffset.x, event.nativeEvent.layoutMeasurement.width)}
      >
        {days.map((day) => {
          const dayItems = itemsByDay[day.key] ?? [];
          return (
            <View key={day.key} style={{ width: pageWidth }}>
              <View style={styles.dayPreview}>
                <View style={styles.dayPreviewHeader}>
                  <Text style={styles.dayPreviewTitle}>
                    {day.isToday ? 'Today' : day.date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                  </Text>
                  {dayItems.length > 0 && <Text style={styles.dayPreviewCount}>{dayItems.length}</Text>}
                </View>
                {weekError ? (
                  <Text style={styles.dayPreviewEmpty}>Couldn’t load the schedule. Pull to refresh.</Text>
                ) : dayItems.length > 0 ? (
                  <View style={styles.dayPreviewList}>
                    {dayItems.slice(0, 4).map((item) => (
                      <View key={item.id} style={styles.dayPreviewRow}>
                        <View style={styles.dayPreviewIcon}>{item.icon}</View>
                        <View style={styles.dayPreviewCopy}>
                          <Text style={styles.dayPreviewName} numberOfLines={1}>{item.name}</Text>
                          <Text style={styles.dayPreviewMeta} numberOfLines={1}>{item.meta}</Text>
                        </View>
                      </View>
                    ))}
                    {dayItems.length > 4 && <Text style={styles.dayPreviewMore}>+ {dayItems.length - 4} more</Text>}
                  </View>
                ) : (
                  <Text style={styles.dayPreviewEmpty}>Nothing planned yet.</Text>
                )}
                <View style={styles.quickAddRow}>
                  <TouchableOpacity style={styles.quickAddButton} onPress={() => onQuickAdd('task')} activeOpacity={0.8}>
                    <Plus size={14} color={COLORS.blue} strokeWidth={2.2} />
                    <Text style={styles.quickAddText}>Task</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.quickAddButton} onPress={() => onQuickAdd('meal')} activeOpacity={0.8}>
                    <Utensils size={14} color="#c07f1d" strokeWidth={2} />
                    <Text style={[styles.quickAddText, styles.quickAddTextMeal]}>Meal</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

export default function DashboardScreen() {
  const { user, profile } = useAuth();
  const { activeProfile, openProfile } = useProfile();
  const { refreshVersion, reportScroll } = useAppNavigation();
  const { width } = useWindowDimensions();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categoryAccounts, setCategoryAccounts] = useState<Account[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [pendingByChild, setPendingByChild] = useState<Record<string, number>>({});
  const [dateOfBirth, setDateOfBirth] = useState<string | null>(null);
  const [retirement, setRetirement] = useState<RetirementSettings | null>(null);
  const [mode, setMode] = useState<DashboardMode>('netWorth');
  const [chartViewportWidth, setChartViewportWidth] = useState(0);
  const [chartPageHeights, setChartPageHeights] = useState<Partial<Record<DashboardMode, number>>>({});
  const contentWidth = Math.min(Math.max(width - 44, 280), 720);
  const chartWidth = Math.max(contentWidth - 40, 220);
  const visibleChartWidth = chartViewportWidth || chartWidth;

  const pageIndex = useSharedValue(0);
  const dragX = useSharedValue(0);
  const pageWidth = useSharedValue(visibleChartWidth);

  useEffect(() => {
    pageWidth.value = visibleChartWidth;
  }, [pageWidth, visibleChartWidth]);

  const commitSwipe = useCallback((next: number) => {
    if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    setMode(CHART_MODE_ORDER[next]);
  }, []);

  const animateToMode = useCallback((nextMode: DashboardMode) => {
    const currentIndex = CHART_MODE_ORDER.indexOf(mode);
    const nextIndex = CHART_MODE_ORDER.indexOf(nextMode);
    if (currentIndex === nextIndex) return;

    dragX.value = withTiming((currentIndex - nextIndex) * pageWidth.value, { duration: 260 + Math.abs(nextIndex - currentIndex) * 50 }, (finished) => {
      if (finished) {
        pageIndex.value = nextIndex;
        dragX.value = 0;
        runOnJS(commitSwipe)(nextIndex);
      }
    });
  }, [commitSwipe, dragX, mode, pageIndex, pageWidth]);

  const swipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-16, 16])
        .failOffsetY([-14, 14])
        .onUpdate((event) => {
          const current = pageIndex.value;
          let dx = event.translationX;
          if ((current === 0 && dx > 0) || (current === CHART_MODE_ORDER.length - 1 && dx < 0)) dx *= 0.28;
          dragX.value = dx;
        })
        .onEnd((event) => {
          const pageSpan = pageWidth.value;
          const current = pageIndex.value;
          let dx = event.translationX;
          if ((current === 0 && dx > 0) || (current === CHART_MODE_ORDER.length - 1 && dx < 0)) dx = 0;
          const next = Math.min(Math.max(current + (dx < 0 ? 1 : -1), 0), CHART_MODE_ORDER.length - 1);
          const shouldCommit = next !== current && (Math.abs(dx) > pageSpan * 0.22 || Math.abs(event.velocityX) > 450);
          if (!shouldCommit) {
            dragX.value = withTiming(0, { duration: 180 });
            return;
          }
          dragX.value = withTiming((current - next) * pageSpan, { duration: 200 }, (finished) => {
            if (finished) {
              pageIndex.value = next;
              dragX.value = 0;
              runOnJS(commitSwipe)(next);
            }
          });
        }),
    [commitSwipe, dragX, pageIndex, pageWidth]
  );

  const swipeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -pageIndex.value * pageWidth.value + dragX.value }],
  }));
  const [range, setRange] = useState<RangeKey>('YTD');
  const [queue, setQueue] = useState<Transaction[]>([]);
  const [postingId, setPostingId] = useState<string | null>(null);
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [splitCategoryIds, setSplitCategoryIds] = useState<(string | null)[]>([]);
  const [splitAmounts, setSplitAmounts] = useState<string[]>(['']);
  const [splitSaving, setSplitSaving] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [overlayTransaction, setOverlayTransaction] = useState<Transaction | null>(null);
  const [overlayNotes, setOverlayNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [weekTasks, setWeekTasks] = useState<WeekTask[]>([]);
  const [weekEvents, setWeekEvents] = useState<WeekEvent[]>([]);
  const [weekMeals, setWeekMeals] = useState<WeekMeal[]>([]);
  const [weekError, setWeekError] = useState(false);
  const [selectedDay, setSelectedDay] = useState(DIAL_PAST_DAYS);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddKind, setQuickAddKind] = useState<'task' | 'meal'>('task');
  const [quickAddTitle, setQuickAddTitle] = useState('');
  const [quickAddSaving, setQuickAddSaving] = useState(false);
  const [quickAddError, setQuickAddError] = useState<string | null>(null);

  const profileId = activeProfile?.id ?? profile?.id ?? null;
  const profileName = activeProfile?.display_name ?? profile?.display_name ?? '';

  const lastRefreshRef = useRef(refreshVersion);

  useEffect(() => {
    const force = refreshVersion !== lastRefreshRef.current;
    lastRefreshRef.current = refreshVersion;
    void load(force);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, user?.id, refreshVersion]);

  useEffect(() => {
    void loadWeek();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, refreshVersion]);

  async function load(force = false): Promise<void> {
    if (!user || !profileId) {
      setLoading(false);
      return;
    }

    setError(null);
    const historyStart = new Date();
    historyStart.setFullYear(historyStart.getFullYear() - 2);
    const historyStartKey = historyStart.toISOString().slice(0, 10);

    try {
      const [accountResult, txResult, queueResult, childResult, budgetResult, settingsResult, retirementResult, categoryResult] = await Promise.all([
        cachedQuery(`dash-accounts:${profileId}`, () =>
          supabase
            .from('user_chart_of_accounts')
            .select('id, display_name, class, account_type, current_balance, include_in_cash_balance, color, icon, start_date, purchase_date')
            .eq('profile_id', profileId)
            .eq('is_active', true)
            .order('current_balance', { ascending: false, nullsFirst: false })
            .limit(200), force),
        cachedQuery(`dash-tx:${profileId}:${historyStartKey}`, () =>
          supabase
            .from('transactions')
            .select('id, description, amount, type, date, status, bank_account_id, category_account_id, is_transfer_pair, is_split, notes')
            .eq('profile_id', profileId)
            .eq('status', 'posted')
            .neq('type', 'transfer')
            .gte('date', historyStartKey)
            .order('date', { ascending: false })
            .limit(3000), force),
        cachedQuery(`dash-queue:${profileId}`, () =>
          supabase
            .from('transactions')
            .select('id, description, amount, type, date, status, bank_account_id, category_account_id, is_transfer_pair, is_split, notes')
            .eq('profile_id', profileId)
            .eq('status', 'pending')
            .neq('type', 'transfer')
            .order('date', { ascending: false })
            .limit(100), force),
        cachedQuery(`dash-children:${profileId}`, () =>
          supabase
            .from('child_profiles')
            .select('id, display_name, child_name, stars_balance, avatar_url, family_role')
            .eq('parent_profile_id', profileId)
            .eq('is_active', true), force),
        cachedQuery(`dash-budgets:${profileId}`, () =>
          supabase
            .from('budgets')
            .select('id, custom_name, allocated_amount, chart_account_id, user_chart_of_accounts(display_name, account_type)')
            .eq('profile_id', profileId)
            .eq('is_active', true)
            .order('order', { ascending: true }), force),
        cachedQuery(`dash-settings:${user.id}`, () =>
          supabase.from('user_settings').select('date_of_birth, avatar_url').eq('id', user.id).maybeSingle(), force),
        cachedQuery(`dash-retirement:${user.id}`, () =>
          supabase.from('retirement_settings').select('retirement_age, monthly_savings, monthly_retirement_spending, assumed_growth_rate, spending_style').eq('user_id', user.id).maybeSingle(), force),
        // Categories have no balance, so they sort last under the balance-ordered
        // accounts query and get truncated by its limit — fetch them separately.
        cachedQuery(`dash-categories:${profileId}`, () =>
          supabase
            .from('user_chart_of_accounts')
            .select('id, display_name, class, account_type, color, icon')
            .eq('profile_id', profileId)
            .eq('is_active', true)
            .in('class', ['expense', 'income'])
            .order('display_name'), force),
      ]);

      const firstError =
        accountResult.error ?? txResult.error ?? queueResult.error ?? childResult.error ?? budgetResult.error ?? settingsResult.error ?? retirementResult.error ?? categoryResult.error;
      if (firstError) throw firstError;

      const loadedQueue = ((queueResult.data ?? []) as Transaction[]).filter((transaction) => !transaction.is_transfer_pair);
      setQueue(loadedQueue);

      const loadedAccounts = (accountResult.data ?? []) as Account[];
      const loadedTransactions = (txResult.data ?? []) as Transaction[];
      const loadedChildren = (childResult.data ?? []) as ChildProfile[];
      setAccounts(loadedAccounts);
      setCategoryAccounts((categoryResult.data ?? []) as Account[]);
      setTransactions(loadedTransactions);
      setChildren(loadedChildren);
      const userSettings = settingsResult.data as { date_of_birth: string | null; avatar_url: string | null } | null;
      setDateOfBirth(userSettings?.date_of_birth ?? null);
      setRetirement((retirementResult.data as RetirementSettings | null) ?? null);

      const budgetRows = (budgetResult.data ?? []) as {
        id: string;
        custom_name: string | null;
        allocated_amount: string | number;
        chart_account_id: string | null;
        user_chart_of_accounts: { display_name: string; account_type: string | null } | { display_name: string; account_type: string | null }[] | null;
      }[];
      const monthStartKey = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
      const monthActivity: Record<string, number> = {};
      for (const transaction of loadedTransactions) {
        if (!transaction.category_account_id || transaction.date < monthStartKey) continue;
        monthActivity[transaction.category_account_id] = (monthActivity[transaction.category_account_id] ?? 0) + Math.abs(transaction.amount);
      }
      setBudgets(
        budgetRows.map((budget) => {
          const account = Array.isArray(budget.user_chart_of_accounts)
            ? budget.user_chart_of_accounts[0]
            : budget.user_chart_of_accounts;
          return {
            id: budget.id,
            name: budget.custom_name || account?.display_name || 'Unnamed',
            accountName: account?.display_name || 'All accounts',
            accountType: account?.account_type ?? null,
            allocated: Number(budget.allocated_amount) || 0,
            spent: monthActivity[budget.chart_account_id ?? ''] ?? 0,
          };
        })
      );

      if (loadedChildren.length > 0) {
        const pending = await cachedQuery(`dash-pending:${profileId}:${loadedChildren.map((child) => child.id).join(',')}`, () =>
          supabase
            .from('task_completions')
            .select('child_profile_id')
            .in('child_profile_id', loadedChildren.map((child) => child.id))
            .eq('status', 'pending'));
        if (pending.error) throw pending.error;
        const pendingData = pending.data as { child_profile_id: string }[] | null;
        const counts: Record<string, number> = {};
        for (const row of pendingData ?? []) {
          counts[row.child_profile_id] = (counts[row.child_profile_id] ?? 0) + 1;
        }
        setPendingByChild(counts);
      } else {
        setPendingByChild({});
      }
    } catch {
      setError('We could not load your dashboard. Pull to refresh and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function loadWeek(): Promise<void> {
    if (!profileId) return;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - DIAL_PAST_DAYS);
    const end = new Date();
    end.setHours(0, 0, 0, 0);
    end.setDate(end.getDate() + DIAL_TOTAL_DAYS - DIAL_PAST_DAYS);
    const startKey = dateKey(start);
    const endKey = dateKey(end);
    const [taskRes, eventRes, mealRes] = await Promise.all([
      supabase
        .from('tasks')
        .select('id, title, due_date, points_value, status, assigned_to_child_id')
        .eq('profile_id', profileId)
        .eq('is_active', true)
        .neq('status', 'approved')
        .gte('due_date', start.toISOString())
        .lt('due_date', end.toISOString()),
      supabase
        .from('calendar_events')
        .select('id, title, event_date, start_time, all_day')
        .eq('profile_id', profileId)
        .gte('event_date', startKey)
        .lt('event_date', endKey),
      supabase
        .from('meal_plan_entries')
        .select('id, custom_meal_name, meal_type, scheduled_date')
        .eq('profile_id', profileId)
        .gte('scheduled_date', startKey)
        .lt('scheduled_date', endKey),
    ]);
    if (taskRes.error || eventRes.error || mealRes.error) {
      setWeekError(true);
      return;
    }
    setWeekError(false);
    setWeekTasks((taskRes.data ?? []) as WeekTask[]);
    setWeekEvents((eventRes.data ?? []) as WeekEvent[]);
    setWeekMeals((mealRes.data ?? []) as WeekMeal[]);
  }

  const trackedAccounts = useMemo(() => accounts.filter((account) => account.class === 'asset' || account.class === 'liability'), [accounts]);

  const netWorthToday = useMemo(
    () =>
      trackedAccounts.reduce((sum, account) => {
        // Liability balances can be stored negative; the debt amount is its
        // absolute value so net worth is always assets minus debts.
        const balance = Number(account.current_balance) || 0;
        return sum + (account.class === 'liability' ? -Math.abs(balance) : balance);
      }, 0),
    [trackedAccounts]
  );

  const cashAccounts = useMemo(
    () => trackedAccounts.filter((account) => account.include_in_cash_balance === true || (account.class !== 'liability' && account.account_type === 'Bank Account')),
    [trackedAccounts]
  );

  const cashToday = useMemo(
    () => cashAccounts.reduce((sum, account) => sum + (Number(account.current_balance) || 0), 0),
    [cashAccounts]
  );

  const postedTransactions = transactions;

  const netWorthStartKey = useMemo(() => historyStartKey(trackedAccounts, postedTransactions), [postedTransactions, trackedAccounts]);

  const queueCategories = useMemo(
    () => [...categoryAccounts].sort((a, b) => a.display_name.localeCompare(b.display_name)),
    [categoryAccounts]
  );

  const needsCategorizeCount = queue.filter((transaction) => !transaction.category_account_id).length;

  const rangeDays = range === 'All' ? null : RANGE_DAYS[range] ?? 365;

  const weekDays = useMemo(
    () =>
      Array.from({ length: DIAL_TOTAL_DAYS }, (_, index) => {
        const date = new Date();
        date.setHours(0, 0, 0, 0);
        date.setDate(date.getDate() + index - DIAL_PAST_DAYS);
        const key = dateKey(date);
        return {
          key,
          date,
          isPast: index < DIAL_PAST_DAYS,
          isToday: index === DIAL_PAST_DAYS,
          tasks: weekTasks.filter((task) => task.due_date !== null && dateKey(new Date(task.due_date)) === key),
          events: weekEvents.filter((event) => event.event_date === key),
          meals: weekMeals.filter((meal) => meal.scheduled_date === key),
        };
      }),
    [weekTasks, weekEvents, weekMeals]
  );

  const selectedDayData = weekDays[selectedDay] ?? null;

  const itemsByDay = useMemo<Record<string, DayItem[]>>(() => {
    const result: Record<string, DayItem[]> = {};
    for (const day of weekDays) {
      const rows: DayItem[] = [];
      for (const task of day.tasks) {
        const child = children.find((item) => item.id === task.assigned_to_child_id);
        const childName = child ? child.display_name ?? child.child_name : null;
        const stars = task.points_value ? `${task.points_value} stars` : null;
        const meta = [childName, stars].filter(Boolean).join(' · ') || 'Task';
        rows.push({ id: `task-${task.id}`, kind: 'task', icon: <Flag size={15} color={COLORS.blue} strokeWidth={1.8} />, name: task.title, meta });
      }
      for (const meal of day.meals) {
        const mealType = meal.meal_type ? meal.meal_type.charAt(0).toUpperCase() + meal.meal_type.slice(1) : 'Meal';
        rows.push({ id: `meal-${meal.id}`, kind: 'meal', icon: <Utensils size={15} color="#c07f1d" strokeWidth={1.8} />, name: meal.custom_meal_name || mealType, meta: mealType });
      }
      for (const event of day.events) {
        rows.push({ id: `event-${event.id}`, kind: 'event', icon: <CalendarDays size={15} color="#7c93a8" strokeWidth={1.8} />, name: event.title || 'Event', meta: event.all_day || !event.start_time ? 'All day' : formatTime(event.start_time) });
      }
      result[day.key] = rows;
    }
    return result;
  }, [children, weekDays]);

  const netWorthHistory = useMemo(
    () => buildHistory(trackedAccounts, postedTransactions, netWorthStartKey),
    [postedTransactions, netWorthStartKey, trackedAccounts]
  );

  const ageFraction = useMemo(() => {
    if (!dateOfBirth) return 0.5;
    const birth = new Date(`${dateOfBirth}T00:00:00`);
    if (Number.isNaN(birth.getTime())) return 0.5;
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    if (now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())) age -= 1;
    return Math.min(Math.max(age / 90, 0), 1);
  }, [dateOfBirth]);

  const cashHistory = useMemo(
    () => buildHistory(cashAccounts, postedTransactions, rangeDays === null ? null : new Date(Date.now() - rangeDays * 86400000).toISOString().slice(0, 10), true),
    [cashAccounts, postedTransactions, rangeDays]
  );

  const projection = useMemo(() => {
    if (!dateOfBirth) return null;
    const spendingStyle = retirement?.spending_style ?? 'moderate';
    const styleMultiplier = SPENDING_STYLE_MULTIPLIER[spendingStyle] ?? 1.0;
    const recentIncome = postedTransactions
      .filter((transaction) => transaction.type === 'income' && transaction.date >= new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10))
      .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
    const recentSpending = postedTransactions
      .filter((transaction) => transaction.type !== 'income' && transaction.date >= new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10))
      .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
    const monthlySavingsDefault = Math.max(0, (recentIncome - recentSpending) / 3) || 2000;
    return buildProjection({
      todayValue: netWorthToday,
      dateOfBirth,
      retirementAge: retirement?.retirement_age ?? 65,
      monthlySavings: retirement?.monthly_savings ?? monthlySavingsDefault,
      monthlySpending: (retirement?.monthly_retirement_spending ?? 5000) * styleMultiplier,
      annualGrowthRate: retirement?.assumed_growth_rate ?? 7,
    });
  }, [dateOfBirth, netWorthToday, postedTransactions, retirement]);

  const monthChange = changeFromLastMonth(netWorthHistory);

  async function saveQuickAdd(): Promise<void> {
    if (!profileId || !selectedDayData) return;
    const title = quickAddTitle.trim();
    if (!title) {
      setQuickAddError(quickAddKind === 'task' ? 'Give the task a name.' : 'Give the meal a name.');
      return;
    }
    setQuickAddSaving(true);
    setQuickAddError(null);
    const dayKey = selectedDayData.key;
    const result = quickAddKind === 'task'
      ? await supabase.from('tasks').insert({
          profile_id: profileId,
          title,
          created_by_user_id: user?.id ?? null,
          due_date: new Date(`${dayKey}T17:00:00`).toISOString(),
        })
      : await supabase.from('meal_plan_entries').insert({
          profile_id: profileId,
          custom_meal_name: title,
          scheduled_date: dayKey,
          meal_type: 'dinner',
        });
    setQuickAddSaving(false);
    if (result.error) {
      setQuickAddError('Could not save. Try again.');
      return;
    }
    setQuickAddOpen(false);
    void loadWeek();
  }

  const spendingRangeSeries = useMemo(() => {
    const today = new Date();
    const todayKey = dateKey(today);
    let start: Date;
    if (range === 'MTD') {
      start = new Date(today.getFullYear(), today.getMonth(), 1);
    } else if (range === 'YTD') {
      start = new Date(today.getFullYear(), 0, 1);
    } else if (range === 'All') {
      const dates = postedTransactions.map((transaction) => new Date(`${transaction.date.slice(0, 10)}T00:00:00`).getTime()).filter((time) => !Number.isNaN(time));
      start = dates.length > 0 ? new Date(Math.min(...dates)) : new Date(today.getFullYear(), today.getMonth(), 1);
    } else {
      const days = range === '30D' ? 29 : range === '3M' ? 91 : range === '6M' ? 182 : 364;
      start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
    }
    const startKey = dateKey(start);
    const dailyByDay = new Map<string, number>();
    for (const transaction of postedTransactions) {
      if (transaction.type !== 'expense') continue;
      const day = transaction.date.slice(0, 10);
      if (day < startKey || day > todayKey) continue;
      dailyByDay.set(day, (dailyByDay.get(day) ?? 0) + Math.abs(transaction.amount));
    }

    const series: { day: number; key: string; label: string; spending: number }[] = [];
    let running = 0;
    for (let date = new Date(start); dateKey(date) <= todayKey; date.setDate(date.getDate() + 1)) {
      const key = dateKey(date);
      running += dailyByDay.get(key) ?? 0;
      series.push({ day: series.length, key, label: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), spending: running });
    }
    return series;
  }, [postedTransactions, range]);

  const spendingRangeTotal = spendingRangeSeries.at(-1)?.spending ?? 0;

  const incomeBars = useMemo(() => {
    const result: { label: string; income: number; spending: number }[] = [];
    for (let index = 11; index >= 0; index -= 1) {
      const date = new Date();
      date.setMonth(date.getMonth() - index);
      const key = monthKey(date);
      const monthTransactions = postedTransactions.filter((transaction) => transaction.date.slice(0, 7) === key);
      result.push({
        label: date.toLocaleDateString('en-US', { month: 'short' }),
        income: monthTransactions.filter((transaction) => transaction.type === 'income').reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0),
        spending: monthTransactions.filter((transaction) => transaction.type !== 'income').reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0),
      });
    }
    return result;
  }, [postedTransactions]);

  const spendingSnapshotItems = useMemo<SnapshotItem[]>(() => {
    const now = new Date();
    const currentMonth = monthKey(now);
    const previousMonths = Array.from({ length: 3 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - index - 1, 1);
      return monthKey(date);
    });
    const currentByCategory: Record<string, number> = {};
    const previousByCategory: Record<string, number> = {};

    for (const transaction of postedTransactions) {
      if (!transaction.category_account_id || transaction.type === 'income') continue;
      const amount = Math.abs(transaction.amount);
      const transactionMonth = transaction.date.slice(0, 7);
      if (transactionMonth === currentMonth) {
        currentByCategory[transaction.category_account_id] = (currentByCategory[transaction.category_account_id] ?? 0) + amount;
      } else if (previousMonths.includes(transactionMonth)) {
        previousByCategory[transaction.category_account_id] = (previousByCategory[transaction.category_account_id] ?? 0) + amount;
      }
    }

    return Array.from(new Set([...Object.keys(currentByCategory), ...Object.keys(previousByCategory)]))
      .map((categoryId) => {
        const account = accounts.find((item) => item.id === categoryId);
        return {
          id: `average-${categoryId}`,
          name: account?.display_name ?? 'Other spending',
          current: currentByCategory[categoryId] ?? 0,
          target: (previousByCategory[categoryId] ?? 0) / previousMonths.length,
          isAverage: true,
          isIncome: account?.account_type === 'earned_income',
        };
      })
      .filter((item) => item.current > 0 || item.target > 0)
      .sort((a, b) => b.current - a.current || b.target - a.target);
  }, [accounts, postedTransactions]);

  const snapshotItems = useMemo<SnapshotItem[]>(
    () => budgets.length > 0
      ? budgets.map((budget) => ({ id: budget.id, name: budget.name, current: budget.spent, target: budget.allocated, isAverage: false, isIncome: budget.accountType === 'earned_income' }))
      : spendingSnapshotItems,
    [budgets, spendingSnapshotItems]
  );

  const monthProgress = useMemo(() => {
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    return now.getDate() / daysInMonth;
  }, []);

  const rangeStartKey = new Date(Date.now() - (rangeDays ?? 3650) * 86400000).toISOString().slice(0, 10);
  const rangeIncome = postedTransactions
    .filter((transaction) => transaction.type === 'income' && transaction.date >= rangeStartKey)
    .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
  const rangeSpending = postedTransactions
    .filter((transaction) => transaction.type !== 'income' && transaction.date >= rangeStartKey)
    .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
  const displayName = profileName || 'Your Profile';

  function accountNameFor(transaction: Transaction): string {
    return accounts.find((account) => account.id === transaction.bank_account_id)?.display_name ?? 'Account';
  }

  async function saveNotes(transaction: Transaction, value: string): Promise<void> {
    setSavingNotes(true);
    const { error: updateError } = await supabase.from('transactions').update({ notes: value || null }).eq('id', transaction.id);
    setSavingNotes(false);
    if (updateError) return;
    const updated = { ...transaction, notes: value || null };
    setOverlayTransaction(updated);
    setQueue((current) => current.map((item) => (item.id === updated.id ? updated : item)));
  }

  function openSplitEditor(): void {
    const transaction = overlayTransaction;
    if (!transaction) return;
    void (async () => {
      const { data: splitRows } = await supabase
        .from('transaction_splits')
        .select('category_account_id, amount')
        .eq('transaction_id', transaction.id)
        .order('created_at');
      const rows = splitRows ?? [];
      if (rows.length > 0) {
        setSplitCategoryIds(rows.map((row: { category_account_id: string | null }) => row.category_account_id));
        setSplitAmounts(rows.map((row: { amount: string | number }) => String(row.amount)));
      } else {
        setSplitCategoryIds(transaction.category_account_id ? [transaction.category_account_id, null] : [null, null]);
        setSplitAmounts([String(transaction.amount), '']);
      }
      setPickerTarget({ kind: 'split', transaction, splitIndex: 0 });
    })();
  }

  async function saveSplit(): Promise<void> {
    const transaction = overlayTransaction;
    if (!transaction) return;
    const rows = splitCategoryIds
      .map((categoryId, index) => ({ categoryId, amount: Number(splitAmounts[index] ?? '') }))
      .filter((row): row is { categoryId: string; amount: number } => row.categoryId !== null && Number.isFinite(row.amount) && row.amount > 0);
    if (rows.length === 0) return;
    const total = rows.reduce((sum, row) => sum + row.amount, 0);
    if (Math.abs(total - Math.abs(transaction.amount)) > 0.01) return;
    setSplitSaving(true);
    const { error: deleteError } = await supabase.from('transaction_splits').delete().eq('transaction_id', transaction.id);
    if (deleteError) {
      setSplitSaving(false);
      return;
    }
    const { error: insertError } = await supabase.from('transaction_splits').insert(
      rows.map((row) => ({
        transaction_id: transaction.id,
        profile_id: profileId,
        category_account_id: row.categoryId,
        amount: row.amount,
      }))
    );
    setSplitSaving(false);
    if (insertError) return;
    await supabase.from('transactions').update({ is_split: true }).eq('id', transaction.id);
    setQueue((current) => current.map((item) => (item.id === transaction.id ? { ...item, is_split: true } : item)));
    setPickerTarget(null);
  }

  async function postTransaction(transaction: Transaction, advance: boolean): Promise<void> {
    if (!transaction.category_account_id) return;
    setPostingId(transaction.id);
    const { error: updateError } = await supabase
      .from('transactions')
      .update({ status: 'posted', posted_at: new Date().toISOString(), posted_by: user?.id ?? null })
      .eq('id', transaction.id);
    setPostingId(null);
    if (updateError) return;

    const remaining = queue.filter((item) => item.id !== transaction.id);
    setQueue(remaining);
    setOverlayTransaction(null);

    if (advance) {
      const next = remaining.find((item) => !item.category_account_id) ?? remaining[0];
      if (next) {
        setOverlayTransaction(next);
        setOverlayNotes(next.notes ?? '');
      } else {
        setOverlayTransaction(null);
      }
    }
  }

  const renderRangePills = (): React.ReactNode => (
    <View style={styles.rangePillRow}>
      {RANGE_OPTIONS.map((option) => (
        <TouchableOpacity key={option} style={[styles.rangePill, range === option && styles.rangePillActive]} onPress={() => setRange(option)} activeOpacity={0.8}>
          <Text style={[styles.rangePillText, range === option && styles.rangePillTextActive]}>{option}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  if (loading) {
    return (
      <View style={styles.loadingCenter}>
        <ActivityIndicator color={COLORS.blue} size="large" />
      </View>
    );
  }

  if (!user || !profileId) {
    return (
      <View style={styles.emptyCenter}>
        <Sparkles size={40} color={COLORS.blue} />
        <Text style={styles.emptyTitle}>No profile yet</Text>
        <Text style={styles.emptyText}>Create your first financial profile from the web app, then it will appear here.</Text>
      </View>
    );
  }

  return (
    <View style={styles.safe}>
      <HouseholdHeader
        displayName={displayName}
        notificationDot={Object.values(pendingByChild).some((count) => count > 0)}
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.content, width >= 900 && styles.contentWide]}
        onScroll={(event) => reportScroll(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={COLORS.blue} />}
        showsVerticalScrollIndicator={false}
      >

        {error && <Text style={styles.errorBanner}>{error}</Text>}

        <View style={styles.quickHousehold}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickHouseholdMembers}
          >
            {children.length > 0 ? children.map((child) => {
              const childName = child.display_name ?? child.child_name;
              const pendingCount = pendingByChild[child.id] ?? 0;
              return (
                <TouchableOpacity
                  key={child.id}
                  style={styles.quickHouseholdChild}
                  onPress={() => {
                    openProfile({ id: child.id, kind: 'child', label: childName, avatarUrl: child.avatar_url, childId: child.id });
                    router.push({ pathname: '/(tabs)/kids/[id]', params: { id: child.id, kind: 'child' } });
                  }}
                  accessibilityLabel={`Open ${childName}`}
                  activeOpacity={0.8}
                >
                  <View style={styles.quickHouseholdAvatarWrap}>
                    {child.avatar_url ? <Image source={{ uri: child.avatar_url }} style={styles.quickHouseholdAvatar} /> : <View style={[styles.quickHouseholdAvatar, styles.quickHouseholdAvatarFallback]}><Text style={styles.quickHouseholdAvatarText}>{initials(childName)}</Text></View>}
                    {pendingCount > 0 && <View style={styles.quickPendingBadge}><Text style={styles.quickPendingBadgeText}>{pendingCount}</Text></View>}
                  </View>
                </TouchableOpacity>
              );
            }) : (
              <Text style={styles.quickHouseholdEmpty}>No child profiles yet.</Text>
            )}
          </ScrollView>
          {selectedDayData && (
            <View style={styles.weekStripWrap}>
              <DaySelector
                key={`selected-day-${selectedDay}`}
                days={weekDays}
                selectedDay={selectedDay}
                onSelectDay={setSelectedDay}
                onDayChange={() => {
                  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
                }}
              />
              <DayDetailsPager
                days={weekDays}
                selectedDay={selectedDay}
                itemsByDay={itemsByDay}
                weekError={weekError}
                onSelectDay={setSelectedDay}
                onDayChange={() => {
                  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
                }}
                onQuickAdd={(kind) => {
                  setQuickAddKind(kind);
                  setQuickAddTitle('');
                  setQuickAddError(null);
                  setQuickAddOpen(true);
                }}
              />
            </View>
          )}
        </View>

        <View style={styles.insightCard}>
          <ChartModeBanner mode={mode} onChange={animateToMode} />
          <GestureDetector gesture={swipeGesture}>
            <View
              style={[styles.chartSwipeViewport, chartPageHeights[mode] ? { height: chartPageHeights[mode] } : null]}
              onLayout={(event) => {
                const measuredWidth = event.nativeEvent.layout.width;
                if (measuredWidth > 0 && measuredWidth !== chartViewportWidth) setChartViewportWidth(measuredWidth);
              }}
            >
              <Animated.View style={[styles.chartSwipeTrack, swipeStyle]}>
                {CHART_MODE_ORDER.map((pageMode) => (
                  <View
                    key={pageMode}
                    style={[styles.chartSwipePage, { width: visibleChartWidth }]}
                    onLayout={(event) => {
                      const measuredHeight = event.nativeEvent.layout.height;
                      if (measuredHeight > 0 && measuredHeight !== chartPageHeights[pageMode]) {
                        setChartPageHeights((current) => ({ ...current, [pageMode]: measuredHeight }));
                      }
                    }}
                  >
                    {pageMode === 'netWorth' && (
                      <TouchableOpacity
                        style={styles.insightBody}
                        disabled={netWorthHistory.length <= 1}
                        onPress={() => router.push('/(tabs)/networth')}
                        activeOpacity={0.9}
                      >
                        {netWorthHistory.length > 1 ? (
                          <NetWorthGraph
                            data={{
                              history: netWorthHistory,
                              projection: projection?.projection ?? ([] as SeriesPoint[]),
                              retirementDate: projection?.retirementDate ?? null,
                              retirementAge: projection?.retirementAge ?? null,
                              todayValue: netWorthToday,
                            }}
                            width={visibleChartWidth}
                            lineColor={CHART_GREEN}
                            fillColor={CHART_GREEN_FILL}
                            showProjection={projection !== null}
                            ageFraction={ageFraction}
                          />
                        ) : (
                          <View style={styles.chartEmpty}><Text style={styles.chartEmptyText}>Add transactions to see your net worth trend.</Text></View>
                        )}
                        <View style={styles.insightSummaryRow}>
                          <Text style={styles.insightValue}>{netWorthToday < 0 ? '-' : ''}{money(netWorthToday)}</Text>
                          <Text style={styles.insightChange}>
                            {monthChange === null
                              ? 'No change yet'
                              : `${monthChange >= 0 ? '+' : '-'}${Math.abs(monthChange).toFixed(1)}% from last month`}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    )}

                    {pageMode === 'balance' && (
                      <TouchableOpacity
                        style={styles.insightBody}
                        disabled={cashHistory.length <= 1}
                        onPress={() => router.push('/(tabs)/banking?tab=accounts')}
                        activeOpacity={0.9}
                      >
                        {cashHistory.length > 1 ? (
                          <NetWorthGraph
                            data={{
                              history: cashHistory,
                              projection: [],
                              retirementDate: null,
                              retirementAge: null,
                              todayValue: cashToday,
                            }}
                            width={visibleChartWidth}
                            lineColor={CHART_BLUE}
                            fillColor={CHART_BLUE_FILL}
                            showProjection={false}
                            ageFraction={ageFraction}
                          />
                        ) : (
                          <View style={styles.chartEmpty}><Text style={styles.chartEmptyText}>No cash activity in this period yet.</Text></View>
                        )}
                        <View style={styles.insightSummaryRow}>
                          <Text style={styles.insightValue}>{money(cashToday)}</Text>
                          <Text style={styles.insightChange}>Total cash across your accounts</Text>
                        </View>
                      </TouchableOpacity>
                    )}

                    {pageMode === 'spending' && (
                      <>
                        <View style={styles.insightSummaryRow}>
                          <Text style={styles.insightValue}>{money(spendingRangeTotal)}</Text>
                          <Text style={styles.insightChange}>spent</Text>
                          <TouchableOpacity onPress={() => router.push('/(tabs)/banking?tab=spending')}>
                            <Text style={styles.detailsLink}>{width >= 500 ? 'View details →' : 'Details →'}</Text>
                          </TouchableOpacity>
                        </View>
                        {spendingRangeSeries.length > 1 ? (
                          <SpendingView
                            values={spendingRangeSeries.map((point) => point.spending)}
                            width={visibleChartWidth}
                            keys={spendingRangeSeries.map((point) => point.key)}
                            labels={spendingRangeSeries.map((point) => point.label)}
                            onOpen={() => router.push('/(tabs)/banking?tab=spending')}
                          />
                        ) : (
                          <View style={styles.chartEmpty}><Text style={styles.chartEmptyText}>No spending in this period yet.</Text></View>
                        )}
                        {renderRangePills()}
                      </>
                    )}

                    {pageMode === 'income' && (
                      <>
                        <View style={styles.insightSummaryRow}>
                          <Text style={styles.insightValue}>{money(rangeIncome - rangeSpending)}</Text>
                        </View>
                        <View style={styles.legendRow}>
                          <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: CHART_GREEN }]} /><Text style={styles.legendText}>Income</Text></View>
                          <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: '#f59e0b' }]} /><Text style={styles.legendText}>Spending</Text></View>
                        </View>
                        <IncomeBars values={incomeBars} width={visibleChartWidth} />
                        {renderRangePills()}
                      </>
                    )}
                  </View>
                ))}
              </Animated.View>
            </View>
          </GestureDetector>
        </View>

        <View style={styles.queueSection}>
          <View style={styles.queueHeader}>
            <SectionHeader title="Recent Transactions" action="View all →" onPress={() => router.push('/(tabs)/banking?tab=transactions')} />
          </View>
          <View style={styles.queueCard}>
            {queue.length > 0 ? queue.slice(0, 5).map((transaction) => {
              const isIncome = transaction.type === 'income';
              const category = accounts.find((item) => item.id === transaction.category_account_id) ?? null;
              const categoryName = category?.display_name ?? '';
              const tint = category ? categoryTint(category) : null;
              const CategoryIcon = category ? getCategoryIcon(category.icon, categoryName) : Tag;
              return (
                <View key={transaction.id} style={styles.queueRowWrap}>
                  <TouchableOpacity
                    style={styles.queueRow}
                    onPress={() => { setOverlayTransaction(transaction); setOverlayNotes(transaction.notes ?? ''); }}
                    activeOpacity={0.7}
                  >
                    <TouchableOpacity
                      style={[styles.queueCategoryIcon, !category && styles.queueCategoryIconEmpty, tint ? { backgroundColor: tint.bg } : null]}
                      onPress={() => setPickerTarget({ kind: 'row', transaction })}
                      activeOpacity={0.7}
                    >
                      <CategoryIcon size={19} color={tint ? tint.fg : COLORS.lightMuted} strokeWidth={1.8} />
                    </TouchableOpacity>
                    <View style={styles.queueCopy}>
                      <Text style={styles.queueName} numberOfLines={1}>{transaction.description || 'Transaction'}</Text>
                      <Text style={styles.queueMeta}>{formatDate(transaction.date)} · {accountNameFor(transaction)}</Text>
                    </View>
                    <View style={styles.queueRight}>
                      <Text style={[styles.queueAmount, { color: isIncome ? CHART_GREEN : COLORS.text }]}>{isIncome ? '+' : '-'}{money(transaction.amount)}</Text>
                      <TouchableOpacity
                        style={[styles.postButton, postingId === transaction.id && styles.postButtonPosting]}
                        disabled={!transaction.category_account_id || postingId !== null}
                        onPress={() => void postTransaction(transaction, false)}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.postButtonText, !transaction.category_account_id && styles.postButtonTextDisabled]}>
                          {postingId === transaction.id ? '…' : 'Post'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </TouchableOpacity>
                </View>
              );
            }) : <Text style={styles.queueEmpty}>You're all caught up. Nothing needs posting.</Text>}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.snapshotCard}>
            <View style={styles.snapshotHeader}>
              <SectionHeader title="Budget & Spending" action="View all →" onPress={() => router.push('/(tabs)/budgeting')} />
            </View>
            {snapshotItems.length > 0 ? (
              <ScrollView style={styles.snapshotScroll} contentContainerStyle={styles.snapshotScrollContent} nestedScrollEnabled showsVerticalScrollIndicator>
                {snapshotItems.map((item) => (
                  <SnapshotProgressRow key={item.id} item={item} monthProgress={monthProgress} onPress={() => router.push('/(tabs)/budgeting')} />
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.snapshotEmpty}>No budgets or spending to show yet.</Text>
            )}
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.goalCard}>
            <View style={styles.goalHeader}>
              <SectionHeader title="Goals & Planning" action="View all →" onPress={() => undefined} />
            </View>
            <View style={styles.goalSummary}>
              <View>
                <Text style={styles.goalTitle}>Total Saved</Text>
                <Text style={styles.goalAmount}>$0 / $21</Text>
              </View>
              <View style={styles.goalPercent}><Text style={styles.goalPercentText}>0%</Text></View>
            </View>
            <View style={styles.goalProgressTrack}><View style={styles.goalProgressFill} /></View>
            <View style={styles.goalRow}>
              <View style={styles.goalIcon}><Target size={18} color={COLORS.blue} strokeWidth={1.8} /></View>
              <View style={styles.goalCopy}><Text style={styles.goalName}>Text Place Holder</Text><View style={styles.goalLine}><View style={styles.goalLineFill} /></View></View>
              <Text style={styles.goalRight}>$0 / $21</Text>
            </View>
          </View>
        </View>

      </ScrollView>

      <Modal visible={pickerTarget !== null} transparent animationType="fade" onRequestClose={() => setPickerTarget(null)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalBackdropTouch} onPress={() => setPickerTarget(null)} activeOpacity={1} />
          <View style={styles.pickerSheet}>
            <View style={styles.pickerHandle} />
            <Text style={styles.pickerTitle}>Choose a category</Text>
            <ScrollView style={styles.pickerScroll} showsVerticalScrollIndicator={false}>
              {queueCategories.map((category) => {
                const selected =
                  pickerTarget?.kind === 'row'
                    ? pickerTarget.transaction.category_account_id === category.id
                    : pickerTarget?.kind === 'overlay'
                      ? overlayTransaction?.category_account_id === category.id
                      : pickerTarget?.kind === 'split' && pickerTarget.splitIndex !== undefined
                        ? splitCategoryIds[pickerTarget.splitIndex] === category.id
                        : false;
                const Icon = getCategoryIcon(category.icon, category.display_name);
                const tint = categoryTint(category);
                return (
                  <TouchableOpacity
                    key={category.id}
                    style={[styles.pickerItem, selected && styles.pickerItemSelected]}
                    onPress={() => {
                      const target = pickerTarget;
                      if (!target) return;
                      if (target.kind === 'row') {
                        void (async () => {
                          const { error: updateError } = await supabase.from('transactions').update({ category_account_id: category.id }).eq('id', target.transaction.id);
                          if (updateError) return;
                          setQueue((current) => current.map((item) => (item.id === target.transaction.id ? { ...item, category_account_id: category.id } : item)));
                        })();
                        setPickerTarget(null);
                      } else if (target.kind === 'overlay') {
                        if (overlayTransaction) {
                          const updated = { ...overlayTransaction, category_account_id: category.id };
                          setOverlayTransaction(updated);
                          setQueue((current) => current.map((item) => (item.id === updated.id ? updated : item)));
                          void supabase.from('transactions').update({ category_account_id: category.id }).eq('id', updated.id);
                        }
                        setPickerTarget(null);
                      } else if (target.kind === 'split' && target.splitIndex !== undefined) {
                        setSplitCategoryIds((current) => current.map((value, index) => (index === target.splitIndex ? category.id : value)));
                        setPickerTarget(null);
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.pickerItemIcon, { backgroundColor: tint.bg }]}>
                      <Icon size={17} color={tint.fg} strokeWidth={1.8} />
                    </View>
                    <Text style={styles.pickerItemText}>{category.display_name}</Text>
                    {selected && <Check size={18} color={COLORS.blue} strokeWidth={2.2} />}
                  </TouchableOpacity>
                );
              })}
              {pickerTarget?.kind === 'split' && (
                <TouchableOpacity style={styles.splitSaveButton} onPress={() => void saveSplit()} disabled={splitSaving} activeOpacity={0.8}>
                  <Text style={styles.splitSaveButtonText}>{splitSaving ? 'Saving…' : 'Save Split'}</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={overlayTransaction !== null} transparent animationType="slide" onRequestClose={() => setOverlayTransaction(null)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalBackdropTouch} onPress={() => setOverlayTransaction(null)} activeOpacity={1} />
          {overlayTransaction && (
            <View style={styles.overlaySheet}>
              <View style={styles.overlayHeader}>
                <Text style={styles.overlayTitle}>Transaction</Text>
                <TouchableOpacity style={styles.overlayClose} onPress={() => setOverlayTransaction(null)} activeOpacity={0.8}>
                  <X size={18} color={COLORS.text} />
                </TouchableOpacity>
              </View>
              {(() => {
                const transaction = overlayTransaction;
                const isIncome = transaction.type === 'income';
                const splits = splitCategoryIds
                  .map((categoryId, index) => ({ categoryId, amount: Number(splitAmounts[index] ?? '') }))
                  .filter((row) => row.categoryId !== null || Number.isFinite(row.amount) && row.amount > 0);
                const hasSplits = transaction.is_split === true && splits.length > 1;
                return (
                  <ScrollView style={styles.overlayBody} showsVerticalScrollIndicator={false}>
                    <Text style={styles.overlayDescription} numberOfLines={2}>{transaction.description || 'Transaction'}</Text>
                    <Text style={[styles.overlayAmount, { color: isIncome ? CHART_GREEN : COLORS.text }]}>{isIncome ? '+' : '-'}{money(transaction.amount)}</Text>
                    <Text style={styles.overlayDate}>{formatDate(transaction.date)} · {accountNameFor(transaction)}</Text>

                    <Text style={styles.overlayFieldLabel}>ACCOUNT</Text>
                    <View style={styles.overlayAccountBox}>
                      <Landmark size={17} color={COLORS.blue} strokeWidth={1.8} />
                      <Text style={styles.overlayAccountText}>{accountNameFor(transaction)}</Text>
                      <Text style={styles.overlayAccountHint}>Set by Plaid</Text>
                    </View>

                    <Text style={styles.overlayFieldLabel}>CATEGORY</Text>
                    {hasSplits ? (
                      splits.map((row, index) => {
                        const category = queueCategories.find((item) => item.id === row.categoryId);
                        const name = category?.display_name ?? 'Choose category';
                        const Icon = category ? getCategoryIcon(category.icon, name) : Tag;
                        const tint = category ? categoryTint(category) : null;
                        return (
                          <TouchableOpacity
                            key={index}
                            style={styles.overlayCategoryRow}
                            onPress={() => setPickerTarget({ kind: 'split', transaction, splitIndex: index })}
                            activeOpacity={0.7}
                          >
                            <View style={[styles.pickerItemIcon, tint ? { backgroundColor: tint.bg } : null]}>
                              <Icon size={16} color={tint ? tint.fg : COLORS.lightMuted} strokeWidth={1.8} />
                            </View>
                            <Text style={[styles.overlayCategoryText, !category && styles.overlayPlaceholder]}>{name}</Text>
                            <TextInput
                              style={styles.splitAmountInput}
                              value={splitAmounts[index] ?? ''}
                              onChangeText={(value) => setSplitAmounts((current) => current.map((item, i) => (i === index ? value : item)))}
                              keyboardType="decimal-pad"
                              placeholder="0.00"
                            />
                          </TouchableOpacity>
                        );
                      })
                    ) : (
                      <TouchableOpacity
                        style={styles.overlayCategoryRow}
                        onPress={() => setPickerTarget({ kind: 'overlay', transaction })}
                        activeOpacity={0.7}
                      >
                        {(() => {
                          const category = categoryAccounts.find((item) => item.id === transaction.category_account_id);
                          const name = category?.display_name ?? 'Choose category';
                          const Icon = category ? getCategoryIcon(category.icon, name) : Tag;
                          const tint = category ? categoryTint(category) : null;
                          return (
                            <View style={[styles.pickerItemIcon, tint ? { backgroundColor: tint.bg } : null]}>
                              <Icon size={16} color={tint ? tint.fg : COLORS.lightMuted} strokeWidth={1.8} />
                            </View>
                          );
                        })()}
                        <Text
                          style={[styles.overlayCategoryText, !transaction.category_account_id && styles.overlayPlaceholder]}
                        >
                          {categoryAccounts.find((item) => item.id === transaction.category_account_id)?.display_name ?? 'Choose category'}
                        </Text>
                        <ChevronDown size={17} color={COLORS.muted} />
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity style={styles.splitToggleButton} onPress={openSplitEditor} activeOpacity={0.8}>
                      <Split size={15} color={COLORS.blue} strokeWidth={1.8} />
                      <Text style={styles.splitToggleText}>{hasSplits ? 'Edit split' : 'Split across categories'}</Text>
                    </TouchableOpacity>

                    <Text style={styles.overlayFieldLabel}>NOTES</Text>
                    <View style={styles.overlayNotesBox}>
                      <TextInput
                        style={styles.overlayNotesInput}
                        value={overlayNotes}
                        onChangeText={setOverlayNotes}
                        onBlur={() => { if (overlayNotes !== (transaction.notes ?? '')) void saveNotes(transaction, overlayNotes); }}
                        multiline
                        placeholder="Add a note…"
                      />
                      {savingNotes && <Text style={styles.savingHint}>Saving…</Text>}
                    </View>
                  </ScrollView>
                );
              })()}
              <View style={styles.overlayActions}>
                <TouchableOpacity
                  style={[styles.overlayActionButton, !overlayTransaction.category_account_id && styles.overlayActionButtonDisabled]}
                  disabled={!overlayTransaction.category_account_id || postingId !== null}
                  onPress={() => void postTransaction(overlayTransaction, false)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.overlayActionText, !overlayTransaction.category_account_id && styles.overlayActionTextDisabled]}>Post & Close</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.overlayActionButton, styles.overlayActionButtonPrimary, !overlayTransaction.category_account_id && styles.overlayActionButtonDisabled]}
                  disabled={!overlayTransaction.category_account_id || postingId !== null}
                  onPress={() => void postTransaction(overlayTransaction, true)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.overlayActionText, styles.overlayActionTextPrimary, !overlayTransaction.category_account_id && styles.overlayActionTextDisabled]}>Post & Next</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </Modal>

      <Modal visible={quickAddOpen} transparent animationType="slide" onRequestClose={() => setQuickAddOpen(false)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity style={styles.modalBackdropTouch} onPress={() => setQuickAddOpen(false)} activeOpacity={1} />
          <View style={styles.overlaySheet}>
            <View style={styles.overlayHeader}>
              <Text style={styles.overlayTitle}>{quickAddKind === 'task' ? 'Add Task' : 'Plan a Meal'}</Text>
              <TouchableOpacity style={styles.overlayClose} onPress={() => setQuickAddOpen(false)} activeOpacity={0.8}>
                <X size={18} color={COLORS.text} />
              </TouchableOpacity>
            </View>
            <View style={styles.quickAddBody}>
              <Text style={styles.overlayFieldLabel}>{quickAddKind === 'task' ? 'TASK' : 'MEAL'} · {selectedDayData?.date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) ?? ''}</Text>
              <View style={styles.quickAddInputWrap}>
                <TextInput
                  style={styles.quickAddInput}
                  value={quickAddTitle}
                  onChangeText={setQuickAddTitle}
                  placeholder={quickAddKind === 'task' ? 'e.g. Take out trash' : 'e.g. Tacos'}
                  autoFocus
                />
              </View>
              {quickAddError && <Text style={styles.quickAddError}>{quickAddError}</Text>}
              <TouchableOpacity
                style={[styles.splitSaveButton, quickAddSaving && styles.postButtonPosting]}
                disabled={quickAddSaving}
                onPress={() => void saveQuickAdd()}
                activeOpacity={0.8}
              >
                <Text style={styles.splitSaveButtonText}>{quickAddSaving ? 'Saving…' : 'Add'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

interface SpendingViewProps {
  values: number[];
  keys: string[];
  labels: string[];
  onOpen: () => void;
  width: number;
}

function SpendingView({ values, keys, labels, onOpen, width }: SpendingViewProps) {
  const height = 190;
  const max = Math.max(...values, 1);
  const stepWidth = width / Math.max(values.length - 1, 1);
  const points: string[] = [];
  values.forEach((value, index) => {
    const x = index * stepWidth;
    const y = height - (value / max) * (height - 20) - 8;
    if (index === 0) {
      points.push(`${x},${y}`);
    } else {
      const previous = points[points.length - 1].split(',');
      points.push(`${x},${Number(previous[1])}`);
      points.push(`${x},${y}`);
    }
  });
  const areaPoints = [`0,${height}`, ...points, `${width},${height}`].join(' ');

  return (
    <View>
      <View style={styles.chartRow}>
        <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          <Polygon points={areaPoints} fill="rgba(245, 158, 11, 0.16)" />
          <Polyline points={points.join(' ')} fill="none" stroke="#f59e0b" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        </Svg>
        <View style={styles.spendingAxisLabels}>
          <Text style={styles.chartAxisLabel}>{money(max, 0)}</Text>
          <Text style={styles.chartAxisLabel}>{money(max / 2, 0)}</Text>
          <Text style={styles.chartAxisLabel}>$0</Text>
        </View>
      </View>
      <View style={[StyleSheet.absoluteFill, styles.chartTapLayer]} pointerEvents="box-none">
        {values.map((_, index) => (
          <Pressable
            key={keys[index] ?? index}
            style={{ position: 'absolute', left: stepWidth * index - stepWidth / 2, width: stepWidth, top: 0, bottom: 0 }}
            onPress={onOpen}
            accessibilityLabel={labels[index] ?? `Point ${index + 1}`}
          />
        ))}
      </View>
      <View style={styles.chartReadoutRow}>
        <Text style={styles.chartReadoutDate}>Tap the chart for details</Text>
        <View style={styles.chartReadoutValues}>
          <Text style={styles.chartReadoutTotal}>{money(values.at(-1) ?? 0)}</Text>
        </View>
      </View>
    </View>
  );
}

interface SectionHeaderProps {
  title: string;
  action: string;
  onPress: () => void;
  light?: boolean;
}

function SectionHeader({ title, action, onPress, light = false }: SectionHeaderProps) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, light && styles.sectionTitleLight]}>{title}</Text>
      <TouchableOpacity onPress={onPress} activeOpacity={0.8}><Text style={[styles.sectionAction, light && styles.sectionActionLight]}>{action}</Text></TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 36 },
  contentWide: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  loadingCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background },
  emptyCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.background, padding: 32 },
  emptyTitle: { marginTop: 14, fontFamily: 'Nunito-Bold', fontSize: 21, color: COLORS.text },
  emptyText: { marginTop: 8, fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 21, textAlign: 'center', color: COLORS.muted },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10, backgroundColor: COLORS.background },
  headerWide: { width: '100%', maxWidth: 792, alignSelf: 'center' },
  brandTop: { fontFamily: 'Inter-Light', fontSize: 9, letterSpacing: 2, color: COLORS.lightMuted },
  brandBottom: { fontFamily: 'Nunito-ExtraBold', fontSize: 16, lineHeight: 19, letterSpacing: 1, color: COLORS.text },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerIconButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border },
  notificationDot: { position: 'absolute', top: 7, right: 8, width: 7, height: 7, borderRadius: 4, backgroundColor: COLORS.red },
  headerAvatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.blue },
  headerAvatarText: { fontFamily: 'Nunito-SemiBold', fontSize: 13, color: COLORS.white },
  modeTabsClip: { position: 'relative', marginHorizontal: -16, overflow: 'hidden', backgroundColor: COLORS.background },
  modeTabs: { minHeight: 42, flexDirection: 'row', alignItems: 'center', alignSelf: 'center' },
  modeTabIndicator: { position: 'absolute', bottom: 7, left: 0, height: 2.5, borderRadius: 2, backgroundColor: COLORS.blue },
  modeTab: { minWidth: 0, paddingHorizontal: 10, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  modeTabDivider: { width: MODE_TAB_DIVIDER_WIDTH, height: 16, backgroundColor: MODE_TAB_DIVIDER_COLOR, borderRadius: 0.5 },
  modeTabText: { fontFamily: 'Nunito-Regular', fontSize: 13, color: COLORS.muted, textAlign: 'center' },
  modeTabTextActive: { fontFamily: 'Nunito-SemiBold', color: COLORS.blue },
  errorBanner: { marginBottom: 16, padding: 12, borderRadius: 12, backgroundColor: '#fff0f0', color: COLORS.red, fontFamily: 'Inter-Medium', fontSize: 12 },
  quickHousehold: { marginTop: -12, marginHorizontal: -16, marginBottom: 16, paddingTop: 108, paddingBottom: 12, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, backgroundColor: COLORS.paleBlue, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#b8d0df' },
  quickHouseholdMembers: { minWidth: '100%', paddingHorizontal: 14, paddingTop: 14, alignItems: 'flex-start', gap: 16 },
  quickHouseholdChild: { width: 74, alignItems: 'center' },
  quickHouseholdAvatarWrap: { position: 'relative', width: 50, height: 50, alignItems: 'center', justifyContent: 'center' },
  quickHouseholdAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: COLORS.blue },
  quickHouseholdAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  quickHouseholdAvatarText: { fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.white },
  quickHouseholdEmpty: { paddingVertical: 8, fontFamily: 'Nunito-Regular', fontSize: 13, color: COLORS.muted },
  quickPendingBadge: { position: 'absolute', top: -2, right: -2, minWidth: 16, height: 16, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: COLORS.red, borderWidth: 2, borderColor: COLORS.paleBlue },
  quickPendingBadgeText: { fontFamily: 'Inter-Bold', fontSize: 8, color: COLORS.white },
  insightCard: { marginHorizontal: -16, paddingHorizontal: 16, paddingTop: 0, paddingBottom: 10, borderRadius: 0, backgroundColor: COLORS.background, shadowOpacity: 0, elevation: 0, overflow: 'hidden' },
  insightBody: { marginTop: 6 },
  chartSwipeViewport: { width: '100%', overflow: 'hidden', marginTop: 6 },
  chartSwipeTrack: { flexDirection: 'row' },
  chartSwipePage: { flexShrink: 0 },
  insightSummaryRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 5, paddingHorizontal: 2 },
  insightValue: { fontFamily: 'Nunito-ExtraBold', fontSize: 23, lineHeight: 28, color: COLORS.text },
  insightChange: { fontFamily: 'Nunito-Regular', fontSize: 12, color: COLORS.text },
  rangePillRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 4, marginBottom: 10, borderRadius: 18, backgroundColor: '#eef0f2' },
  rangePill: { minWidth: 30, paddingHorizontal: 4, paddingVertical: 6, alignItems: 'center', borderRadius: 14 },
  rangePillActive: { backgroundColor: COLORS.white, shadowColor: '#85909c', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  rangePillText: { fontFamily: 'Nunito-Regular', fontSize: 10, color: COLORS.text },
  rangePillTextActive: { fontFamily: 'Nunito-SemiBold' },
  chartRow: { flexDirection: 'row', alignItems: 'stretch', marginTop: 2 },
  chartAxisLabel: { fontFamily: 'Nunito-Regular', fontSize: 10, color: COLORS.muted },
  spendingAxisLabels: { position: 'absolute', top: 0, right: 4, alignItems: 'flex-end' },
  chartEmpty: { minHeight: 200, alignItems: 'center', justifyContent: 'center' },
  chartEmptyText: { fontFamily: 'Nunito-Regular', fontSize: 14, color: COLORS.lightMuted },
  filterRow: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  filterButton: { minHeight: 38, flex: 1, paddingHorizontal: 8, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border },
  filterButtonText: { flexShrink: 1, fontFamily: 'Nunito-SemiBold', fontSize: 12, color: COLORS.text, textAlign: 'center' },
  detailsLink: { fontFamily: 'Nunito-SemiBold', fontSize: 12, color: '#3f9dd6' },
  chartTapLayer: { zIndex: 1 },
  chartReadoutRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4, paddingTop: 6, paddingHorizontal: 2 },
  chartReadoutDate: { fontFamily: 'Nunito-Regular', fontSize: 11, color: COLORS.muted },
  chartReadoutValues: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chartReadoutDaily: { fontFamily: 'Nunito-Regular', fontSize: 11, color: COLORS.muted },
  chartReadoutTotal: { fontFamily: 'Nunito-SemiBold', fontSize: 13, color: '#b45309' },
  legendRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginBottom: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontFamily: 'Nunito-Regular', fontSize: 12, color: COLORS.muted },
  section: { marginTop: 16 },
  queueSection: { marginTop: 16, marginHorizontal: -16, borderRadius: 0, backgroundColor: COLORS.white, borderTopWidth: 1, borderBottomWidth: 1, borderColor: COLORS.border, overflow: 'hidden' },
  queueHeader: { paddingHorizontal: 16, paddingTop: 12 },
  queueCard: { backgroundColor: COLORS.white, overflow: 'hidden' },
  queueRowWrap: { paddingHorizontal: 10 },
  queueRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 7 },
  queueCategoryIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  queueCategoryIconEmpty: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#a9b7c4' },
  queueCopy: { flex: 1, minWidth: 0 },
  queueName: { fontFamily: 'Nunito-SemiBold', fontSize: 13.5, color: COLORS.text },
  queueMeta: { marginTop: 1, fontFamily: 'Nunito-Regular', fontSize: 11.5, color: COLORS.muted },
  queueRight: { alignItems: 'flex-end', gap: 1 },
  queueAmount: { fontFamily: 'Nunito-SemiBold', fontSize: 13.5 },
  postButton: { minHeight: 21, paddingHorizontal: 0, alignItems: 'center', justifyContent: 'center' },
  postButtonPosting: { opacity: 0.6 },
  postButtonText: { fontFamily: 'Nunito-SemiBold', fontSize: 12, color: COLORS.blue },
  postButtonTextDisabled: { color: COLORS.lightMuted },
  queueEmpty: { paddingVertical: 24, fontFamily: 'Nunito-Regular', fontSize: 14, color: COLORS.muted, textAlign: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(16, 24, 39, 0.45)', justifyContent: 'flex-end' },
  modalBackdropTouch: { flex: 1 },
  pickerSheet: { maxHeight: '70%', backgroundColor: COLORS.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: 24 },
  pickerHandle: { alignSelf: 'center', marginTop: 10, marginBottom: 6, width: 40, height: 4, borderRadius: 2, backgroundColor: '#d7dee5' },
  pickerTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: 16, color: COLORS.text, textAlign: 'center', marginBottom: 10 },
  pickerScroll: { paddingHorizontal: 16 },
  pickerItem: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10, paddingHorizontal: 10, borderRadius: 12 },
  pickerItemSelected: { backgroundColor: COLORS.primarySoft },
  pickerItemIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  pickerItemText: { flex: 1, fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.text },
  splitSaveButton: { marginTop: 10, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.blue },
  splitSaveButtonText: { fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.white },
  overlaySheet: { maxHeight: '88%', backgroundColor: COLORS.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 20 },
  overlayHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingTop: 16, paddingRight: 14 },
  overlayTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: 16, color: COLORS.text },
  overlayClose: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#eef2f6' },
  overlayBody: { paddingHorizontal: 20, paddingTop: 10 },
  overlayDescription: { fontFamily: 'Nunito-SemiBold', fontSize: 16, color: COLORS.text },
  overlayAmount: { marginTop: 3, fontFamily: 'Nunito-ExtraBold', fontSize: 21 },
  overlayDate: { marginTop: 2, fontFamily: 'Nunito-Regular', fontSize: 12.5, color: COLORS.muted },
  overlayFieldLabel: { marginTop: 18, marginBottom: 7, fontFamily: 'Inter-SemiBold', fontSize: 10.5, letterSpacing: 1, color: COLORS.lightMuted },
  overlayAccountBox: { minHeight: 46, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#f1f4f7', borderWidth: 1, borderColor: COLORS.border },
  overlayAccountText: { flex: 1, fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.text },
  overlayAccountHint: { fontFamily: 'Nunito-Regular', fontSize: 11, color: COLORS.lightMuted },
  overlayCategoryRow: { minHeight: 46, paddingHorizontal: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white },
  overlayCategoryText: { flex: 1, fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.text },
  overlayPlaceholder: { color: COLORS.lightMuted },
  splitAmountInput: { width: 84, minHeight: 34, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#f7f9fb', fontFamily: 'Nunito-SemiBold', fontSize: 13, color: COLORS.text, textAlign: 'right' },
  splitToggleButton: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  splitToggleText: { fontFamily: 'Nunito-SemiBold', fontSize: 12.5, color: COLORS.blue },
  overlayNotesBox: { minHeight: 64, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white },
  overlayNotesInput: { fontFamily: 'Nunito-Regular', fontSize: 14, color: COLORS.text, padding: 0, minHeight: 48, textAlignVertical: 'top' },
  savingHint: { marginTop: 2, fontFamily: 'Nunito-Regular', fontSize: 10.5, color: COLORS.lightMuted },
  overlayActions: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 14 },
  overlayActionButton: { flex: 1, minHeight: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: COLORS.blue },
  overlayActionButtonPrimary: { backgroundColor: COLORS.blue },
  overlayActionButtonDisabled: { borderColor: '#dfe5ea', backgroundColor: '#f2f5f8' },
  overlayActionText: { fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.blue },
  overlayActionTextPrimary: { color: COLORS.white },
  overlayActionTextDisabled: { color: COLORS.lightMuted },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontFamily: 'Nunito-ExtraBold', fontSize: 18, color: COLORS.text },
  sectionTitleLight: { color: COLORS.text },
  sectionAction: { fontFamily: 'Nunito-Regular', fontSize: 13, color: COLORS.text },
  sectionActionLight: { color: COLORS.blueDark },
  sectionEmptyText: { paddingVertical: 26, fontFamily: 'Nunito-Regular', fontSize: 15, color: COLORS.muted, textAlign: 'center' },
  snapshotCard: { maxHeight: 264, borderRadius: 18, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, shadowColor: '#708092', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2, overflow: 'hidden' },
  snapshotHeader: { paddingHorizontal: 14, paddingTop: 14 },
  snapshotScroll: { maxHeight: 208 },
  goalCard: { borderRadius: 18, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, shadowColor: '#708092', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2, overflow: 'hidden' },
  goalHeader: { paddingHorizontal: 14, paddingTop: 14 },
  snapshotScrollContent: { paddingBottom: 12 },
  snapshotEmpty: { paddingHorizontal: 14, paddingBottom: 18, fontFamily: 'Nunito-Regular', fontSize: 14, color: COLORS.muted, textAlign: 'center' },
  snapshotRow: { minHeight: 40, paddingHorizontal: 14, paddingVertical: 4, justifyContent: 'center' },
  snapshotPill: { position: 'relative', minHeight: 30, borderRadius: 8, borderWidth: 1, overflow: 'hidden', justifyContent: 'center' },
  snapshotPillFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  snapshotMonthMarker: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: '#b8c6d2' },
  snapshotPillContent: { minHeight: 28, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  snapshotLabelRow: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6 },
  snapshotName: { flexShrink: 1, fontFamily: 'Nunito-SemiBold', fontSize: 13.5, color: COLORS.text },
  snapshotPercent: { fontFamily: 'Nunito-Regular', fontSize: 11, color: COLORS.muted },
  snapshotAmount: { flexShrink: 0, fontFamily: 'Nunito-SemiBold', fontSize: 12.5, color: COLORS.text },
  snapshotAmountOver: { color: COLORS.red },
  snapshotTarget: { fontFamily: 'Nunito-Regular', color: COLORS.muted },
  goalSummary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 15 },
  goalTitle: { fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.text },
  goalAmount: { marginTop: 1, fontFamily: 'Nunito-Regular', fontSize: 14, color: COLORS.muted },
  goalPercent: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 16, backgroundColor: '#e3f3ed', borderWidth: 1, borderColor: COLORS.green },
  goalPercentText: { fontFamily: 'Nunito-SemiBold', fontSize: 12, color: COLORS.green },
  goalProgressTrack: { height: 5, marginHorizontal: 16, marginTop: 9, borderRadius: 3, backgroundColor: '#d5dbe1', overflow: 'hidden' },
  goalProgressFill: { width: '40%', height: 5, borderRadius: 3, backgroundColor: '#8c98a6' },
  goalRow: { minHeight: 58, marginTop: 12, padding: 10, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#f5f7f9', borderWidth: 1, borderColor: COLORS.border },
  goalIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#e4ebf1' },
  goalCopy: { flex: 1 },
  goalName: { fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.text },
  goalLine: { height: 5, marginTop: 9, borderRadius: 3, backgroundColor: '#d5dbe1', overflow: 'hidden' },
  goalLineFill: { width: '0%', height: 5, borderRadius: 3, backgroundColor: COLORS.blue },
  goalRight: { fontFamily: 'Nunito-Regular', fontSize: 13, color: COLORS.muted },
  weekStripWrap: { paddingHorizontal: 12, paddingTop: 12 },
  dateSelectorRow: { flexDirection: 'row', gap: 4 },
  dateTile: { flex: 1, minHeight: 48, paddingVertical: 5, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255, 255, 255, 0.28)', borderWidth: 1, borderColor: 'rgba(184, 208, 223, 0.45)' },
  dateTileActive: { backgroundColor: COLORS.white, borderColor: '#8fb4ca', shadowColor: '#5c7b91', shadowOpacity: 0.16, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  dateTileNumber: { fontFamily: 'Nunito-ExtraBold', fontSize: 14, lineHeight: 17, color: COLORS.text },
  dateTileNumberActive: { color: COLORS.blue },
  dateTileWeekday: { marginTop: 1, fontFamily: 'Inter-SemiBold', fontSize: 7.5, letterSpacing: 0.45, color: COLORS.muted },
  dateTileWeekdayActive: { color: COLORS.blueDark },
  dayPagerViewport: { marginTop: 10, overflow: 'hidden' },
  dayPreview: { padding: 12, borderRadius: 14, backgroundColor: COLORS.white, borderWidth: 1, borderColor: 'rgba(184, 208, 223, 0.7)' },
  dayPreviewHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  dayPreviewTitle: { flex: 1, fontFamily: 'Nunito-ExtraBold', fontSize: 13.5, color: COLORS.text },
  dayPreviewCount: { minWidth: 20, paddingHorizontal: 6, height: 18, borderRadius: 9, textAlign: 'center', textAlignVertical: 'center', fontFamily: 'Inter-Bold', fontSize: 10.5, color: COLORS.white, backgroundColor: COLORS.blue, overflow: 'hidden' },
  dayPreviewList: { marginTop: 8, gap: 2 },
  dayPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 4 },
  dayPreviewIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f1f5f8' },
  dayPreviewCopy: { flex: 1, minWidth: 0 },
  dayPreviewName: { fontFamily: 'Nunito-SemiBold', fontSize: 12.5, color: COLORS.text },
  dayPreviewMeta: { marginTop: 1, fontFamily: 'Nunito-Regular', fontSize: 10.5, color: COLORS.muted },
  dayPreviewMore: { paddingLeft: 37, paddingVertical: 3, fontFamily: 'Nunito-Regular', fontSize: 10.5, color: COLORS.muted },
  dayPreviewEmpty: { marginTop: 8, fontFamily: 'Nunito-Regular', fontSize: 12, color: COLORS.muted },
  quickAddRow: { marginTop: 10, flexDirection: 'row', gap: 8 },
  quickAddButton: { flex: 1, height: 34, borderRadius: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: COLORS.paleBlue, borderWidth: 1, borderColor: '#b8d0df' },
  quickAddText: { fontFamily: 'Nunito-SemiBold', fontSize: 12, color: COLORS.blueDark },
  quickAddTextMeal: { color: '#a06a10' },
  quickAddBody: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 24 },
  quickAddInputWrap: { marginTop: 2, minHeight: 46, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#f7f9fb', justifyContent: 'center' },
  quickAddInput: { fontFamily: 'Nunito-SemiBold', fontSize: 14, color: COLORS.text, padding: 0 },
  quickAddError: { marginTop: 8, fontFamily: 'Nunito-Regular', fontSize: 12, color: COLORS.red },
});
