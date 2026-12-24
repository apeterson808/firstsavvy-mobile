import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertCircle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Flag,
  Utensils,
  X,
} from 'lucide-react-native';
import { HouseholdHeader } from '@/components/shell/HouseholdHeader';
import { supabase } from '@/lib/supabase';
import { useProfile } from '@/context/ProfileContext';
import { useAuth } from '@/context/AuthContext';
import { useAppNavigation } from '@/context/AppNavigationContext';
import { COLORS } from '@/lib/theme';

interface CalendarEvent {
  id: string;
  title: string | null;
  event_date: string;
  start_time: string | null;
  all_day: boolean | null;
  assigned_to_child_id: string | null;
  color: string | null;
}

interface MealEntry {
  id: string;
  custom_meal_name: string | null;
  meal_type: string | null;
  scheduled_date: string;
}

interface TaskRow {
  id: string;
  title: string | null;
  due_date: string | null;
  reset_mode: string | null;
  frequency: string | null;
  points_value: number | null;
}

interface TaskAssignment {
  task_id: string;
  child_profile_id: string;
}

interface ChildProfile {
  id: string;
  child_name: string | null;
  display_name: string | null;
}

interface CalendarPreferences {
  child_colors: Record<string, string> | null;
}

const CHILD_COLOR_PALETTE = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];
const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MEAL_ORDER = ['breakfast', 'lunch', 'dinner', 'snack'] as const;

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function assignChildColors(children: ChildProfile[], existing: Record<string, string> | null): Record<string, string> {
  const result: Record<string, string> = { ...(existing ?? {}) };
  const used = new Set(Object.values(result));
  let index = 0;
  for (const child of children) {
    if (!result[child.id]) {
      while (used.has(CHILD_COLOR_PALETTE[index % CHILD_COLOR_PALETTE.length])) index += 1;
      result[child.id] = CHILD_COLOR_PALETTE[index % CHILD_COLOR_PALETTE.length];
      used.add(result[child.id]);
      index += 1;
    }
  }
  return result;
}

// Mirrors the web app's taskAppearsOnDay: dated tasks show on their due date;
// recurring tasks repeat daily or within the current week from today onward.
function taskAppearsOnDay(task: TaskRow, day: Date): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const dayStart = new Date(day);
  dayStart.setHours(0, 0, 0, 0);

  if (task.due_date) return task.due_date.slice(0, 10) === dateKey(day);
  if (dayStart < today) return false;

  const isRecurring = task.frequency === 'always_available' || task.reset_mode === 'daily' || task.reset_mode === 'weekly';
  if (!isRecurring) return false;
  if (task.reset_mode === 'daily' || task.frequency === 'always_available') return true;

  const weekStart = new Date(today);
  weekStart.setDate(today.getDate() - today.getDay());
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  return dayStart >= weekStart && dayStart <= weekEnd;
}

function formatTime(value: string): string {
  const [hours, minutes] = value.split(':').map(Number);
  const parsed = new Date();
  parsed.setHours(hours || 0, minutes || 0);
  return parsed.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

interface DayCell {
  key: string;
  date: Date;
  inMonth: boolean;
  isToday: boolean;
  hasMeal: boolean;
  hasTask: boolean;
  hasEvent: boolean;
  childDots: string[];
}

export default function CalendarScreen() {
  const { activeProfile } = useProfile();
  const { profile } = useAuth();
  const { refreshVersion } = useAppNavigation();
  const displayName = activeProfile?.display_name ?? profile?.display_name ?? 'Your Profile';

  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [assignments, setAssignments] = useState<TaskAssignment[]>([]);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [childColors, setChildColors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profileId = activeProfile?.id ?? null;

  const monthRange = useMemo(() => {
    const first = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
    const last = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0);
    const rangeStart = new Date(first);
    rangeStart.setDate(first.getDate() - first.getDay());
    const rangeEnd = new Date(last);
    rangeEnd.setDate(last.getDate() + (6 - last.getDay()));
    return { start: dateKey(rangeStart), end: dateKey(rangeEnd) };
  }, [currentMonth]);

  const load = useCallback(async (): Promise<void> => {
    if (!profileId) {
      setLoading(false);
      return;
    }
    setError(null);
    const [eventRes, mealRes, taskRes, assignmentRes, childRes, prefRes] = await Promise.all([
      supabase
        .from('calendar_events')
        .select('id, title, event_date, start_time, all_day, assigned_to_child_id, color')
        .eq('profile_id', profileId)
        .gte('event_date', monthRange.start)
        .lte('event_date', monthRange.end)
        .order('event_date')
        .order('start_time', { ascending: true, nullsFirst: true }),
      supabase
        .from('meal_plan_entries')
        .select('id, custom_meal_name, meal_type, scheduled_date')
        .eq('profile_id', profileId)
        .gte('scheduled_date', monthRange.start)
        .lte('scheduled_date', monthRange.end)
        .order('scheduled_date'),
      supabase
        .from('tasks')
        .select('id, title, due_date, reset_mode, frequency, points_value')
        .eq('profile_id', profileId)
        .eq('is_active', true),
      supabase
        .from('task_assignments')
        .select('task_id, child_profile_id')
        .eq('is_active', true),
      supabase
        .from('child_profiles')
        .select('id, child_name, display_name')
        .eq('parent_profile_id', profileId)
        .eq('is_active', true),
      supabase
        .from('calendar_preferences')
        .select('child_colors')
        .eq('profile_id', profileId)
        .maybeSingle(),
    ]);

    if (eventRes.error || mealRes.error || taskRes.error || childRes.error) {
      setError('We could not load your calendar. Pull down to refresh.');
    } else {
      setError(null);
      setEvents((eventRes.data ?? []) as CalendarEvent[]);
      setMeals((mealRes.data ?? []) as MealEntry[]);
      setTasks((taskRes.data ?? []) as TaskRow[]);
      setAssignments((assignmentRes.data ?? []) as TaskAssignment[]);
      const childRows = (childRes.data ?? []) as ChildProfile[];
      setChildren(childRows);
      setChildColors(assignChildColors(childRows, ((prefRes.data as CalendarPreferences | null)?.child_colors) ?? null));
    }
    setLoading(false);
    setRefreshing(false);
  }, [monthRange, profileId]);

  useEffect(() => {
    void load();
  }, [load, refreshVersion]);

  const grid: DayCell[] = useMemo(() => {
    const { start } = monthRange;
    const startDate = new Date(`${start}T00:00:00`);
    const todayKey = dateKey(new Date());
    const cells: DayCell[] = [];
    for (let index = 0; index < 42; index += 1) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + index);
      const key = dateKey(date);
      const childDots: string[] = [];
      let hasMeal = meals.some((meal) => meal.scheduled_date === key);
      let hasTask = tasks.some((task) => taskAppearsOnDay(task, date));
      let hasEvent = events.some((event) => event.event_date === key);
      if (hasTask) {
        for (const assignment of assignments) {
          if (!assignments.some((row) => row.task_id === assignment.task_id)) continue;
        }
        const dayTaskIds = new Set(tasks.filter((task) => taskAppearsOnDay(task, date)).map((task) => task.id));
        for (const assignment of assignments) {
          if (dayTaskIds.has(assignment.task_id) && childColors[assignment.child_profile_id] && !childDots.includes(childColors[assignment.child_profile_id])) {
            childDots.push(childColors[assignment.child_profile_id]);
          }
        }
      }
      if (hasEvent) {
        for (const event of events.filter((row) => row.event_date === key)) {
          if (event.assigned_to_child_id && childColors[event.assigned_to_child_id] && !childDots.includes(childColors[event.assigned_to_child_id])) {
            childDots.push(childColors[event.assigned_to_child_id]);
          }
        }
      }
      cells.push({ key, date, inMonth: date.getMonth() === currentMonth.getMonth(), isToday: key === todayKey, hasMeal, hasTask, hasEvent, childDots });
    }
    return cells;
  }, [assignments, childColors, currentMonth, events, meals, monthRange, tasks]);

  const selectedKey = selectedDate ? dateKey(selectedDate) : null;
  const selectedEvents = useMemo(() => (selectedKey ? events.filter((event) => event.event_date === selectedKey) : []), [events, selectedKey]);
  const selectedMeals = useMemo(() => {
    if (!selectedKey) return [];
    return MEAL_ORDER.map((mealType) => meals.find((meal) => meal.scheduled_date === selectedKey && (meal.meal_type ?? 'dinner') === mealType))
      .filter((meal): meal is MealEntry => meal !== undefined);
  }, [meals, selectedKey]);
  const selectedTasks = useMemo(() => (selectedDate ? tasks.filter((task) => taskAppearsOnDay(task, selectedDate)) : []), [selectedDate, tasks]);

  const childName = (childId: string | null): string | null => {
    if (!childId) return null;
    const child = children.find((row) => row.id === childId);
    return child?.display_name ?? child?.child_name ?? null;
  };

  const monthLabel = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  function changeMonth(delta: number): void {
    setCurrentMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <HouseholdHeader displayName={displayName} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={COLORS.blue} />}
      >
        <View style={styles.titleRow}>
          <View>
            <Text style={styles.eyebrow}>FAMILY</Text>
            <Text style={styles.title}>Calendar</Text>
          </View>
        </View>

        {error && (
          <View style={styles.errorCard}>
            <AlertCircle size={18} color={COLORS.red} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.card}>
          <View style={styles.monthRow}>
            <TouchableOpacity style={styles.monthArrow} onPress={() => changeMonth(-1)} accessibilityLabel="Previous month">
              <ChevronLeft size={18} color={COLORS.blueDark} />
            </TouchableOpacity>
            <Text style={styles.monthLabel}>{monthLabel}</Text>
            <TouchableOpacity style={styles.monthArrow} onPress={() => changeMonth(1)} accessibilityLabel="Next month">
              <ChevronRight size={18} color={COLORS.blueDark} />
            </TouchableOpacity>
          </View>

          <View style={styles.dowRow}>
            {DOW_SHORT.map((day) => (
              <Text key={day} style={styles.dowText}>{day}</Text>
            ))}
          </View>

          <View style={styles.grid}>
            {grid.map((cell) => (
              <TouchableOpacity
                key={cell.key}
                style={[styles.dayCell, !cell.inMonth && styles.dayCellMuted, cell.isToday && styles.dayCellToday, selectedKey === cell.key && styles.dayCellSelected]}
                onPress={() => setSelectedDate(cell.date)}
                activeOpacity={0.7}
              >
                <Text style={[styles.dayNumber, !cell.inMonth && styles.dayNumberMuted, cell.isToday && styles.dayNumberToday]}>
                  {cell.date.getDate()}
                </Text>
                <View style={styles.dotRow}>
                  {cell.hasMeal && <View style={[styles.dot, styles.dotMeal]} />}
                  {cell.hasTask && <View style={[styles.dot, styles.dotTask]} />}
                  {cell.hasEvent && <View style={[styles.dot, styles.dotEvent]} />}
                </View>
                {cell.childDots.length > 0 && (
                  <View style={styles.dotRow}>
                    {cell.childDots.slice(0, 4).map((color, index) => (
                      <View key={index} style={[styles.dot, styles.dotChild, { backgroundColor: color }]} />
                    ))}
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.legend}>
            <View style={styles.legendItem}><View style={[styles.dot, styles.dotMeal]} /><Text style={styles.legendText}>Meals</Text></View>
            <View style={styles.legendItem}><View style={[styles.dot, styles.dotTask]} /><Text style={styles.legendText}>Tasks</Text></View>
            <View style={styles.legendItem}><View style={[styles.dot, styles.dotEvent]} /><Text style={styles.legendText}>Events</Text></View>
          </View>
        </View>

        {children.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Family</Text>
            <View style={styles.childRow}>
              {children.map((child) => (
                <View key={child.id} style={styles.childChip}>
                  <View style={[styles.childDot, { backgroundColor: childColors[child.id] ?? COLORS.blue }]} />
                  <Text style={styles.childChipText}>{child.display_name ?? child.child_name ?? 'Child'}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      <Modal visible={selectedDate !== null} transparent animationType="slide" onRequestClose={() => setSelectedDate(null)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={styles.modalBackdropTouch} onPress={() => setSelectedDate(null)} />
          {selectedDate && (
            <View style={styles.sheet}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <View style={styles.sheetTitleWrap}>
                  <CalendarIcon size={17} color={COLORS.blueDark} />
                  <Text style={styles.sheetTitle}>
                    {selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setSelectedDate(null)} accessibilityLabel="Close day details">
                  <X size={19} color={COLORS.muted} />
                </TouchableOpacity>
              </View>
              <ScrollView style={styles.sheetBody} showsVerticalScrollIndicator={false}>
                {selectedMeals.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>MEALS</Text>
                    {selectedMeals.map((meal) => (
                      <View key={meal.id} style={styles.itemRow}>
                        <View style={[styles.itemIcon, styles.mealIcon]}><Utensils size={14} color="#c07f1d" /></View>
                        <Text style={styles.itemName} numberOfLines={1}>{meal.custom_meal_name || (meal.meal_type ?? 'Meal').replace(/^\w/, (c) => c.toUpperCase())}</Text>
                        <Text style={styles.itemMeta}>{(meal.meal_type ?? 'meal').replace(/^\w/, (c) => c.toUpperCase())}</Text>
                      </View>
                    ))}
                  </View>
                )}
                {selectedTasks.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>TASKS</Text>
                    {selectedTasks.map((task) => {
                      const childNames = assignments
                        .filter((assignment) => assignment.task_id === task.id)
                        .map((assignment) => childName(assignment.child_profile_id))
                        .filter((name): name is string => name !== null);
                      const color = assignments.find((assignment) => assignment.task_id === task.id && childColors[assignment.child_profile_id]);
                      return (
                        <View key={task.id} style={styles.itemRow}>
                          <View style={[styles.itemIcon, { backgroundColor: color ? (childColors[color.child_profile_id] ?? COLORS.blueSoft) + '22' : COLORS.blueSoft }]}>
                            <Flag size={14} color={color ? childColors[color.child_profile_id] ?? COLORS.blue : COLORS.blue} />
                          </View>
                          <Text style={styles.itemName} numberOfLines={1}>{task.title ?? 'Task'}</Text>
                          <Text style={styles.itemMeta} numberOfLines={1}>{childNames.join(', ') || (task.points_value ? `${task.points_value} stars` : '')}</Text>
                        </View>
                      );
                    })}
                  </View>
                )}
                {selectedEvents.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>EVENTS</Text>
                    {selectedEvents.map((event) => {
                      const child = childName(event.assigned_to_child_id);
                      return (
                        <View key={event.id} style={styles.itemRow}>
                          <View style={[styles.itemIcon, { backgroundColor: (event.color ?? COLORS.blue) + '22' }]}>
                            <View style={[styles.eventDot, { backgroundColor: event.color ?? COLORS.blue }]} />
                          </View>
                          <Text style={styles.itemName} numberOfLines={1}>{event.title ?? 'Event'}</Text>
                          <Text style={styles.itemMeta}>{child ?? (event.all_day === false && event.start_time ? formatTime(event.start_time) : 'All day')}</Text>
                        </View>
                      );
                    })}
                  </View>
                )}
                {selectedMeals.length === 0 && selectedTasks.length === 0 && selectedEvents.length === 0 && (
                  <View style={styles.emptyDay}>
                    <Text style={styles.emptyDayText}>Nothing planned for this day.</Text>
                  </View>
                )}
              </ScrollView>
            </View>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  content: { padding: 16, paddingBottom: 44, gap: 14 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 10, letterSpacing: 1.2, color: COLORS.lightMuted },
  title: { fontFamily: 'Nunito-ExtraBold', fontSize: 28, lineHeight: 34, color: COLORS.text, marginTop: 2 },
  errorCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.errorSoft,
    borderWidth: 1, borderColor: '#f3c6c8', borderRadius: 14, padding: 12,
  },
  errorText: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, color: COLORS.red },
  card: {
    backgroundColor: COLORS.white, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, padding: 15,
  },
  cardTitle: { fontFamily: 'Nunito-Bold', fontSize: 16, color: COLORS.text, marginBottom: 10 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  monthArrow: {
    width: 34, height: 34, borderRadius: 10, backgroundColor: COLORS.blueSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  monthLabel: { fontFamily: 'Nunito-Bold', fontSize: 17, color: COLORS.text },
  dowRow: { flexDirection: 'row', marginBottom: 4 },
  dowText: { flex: 1, textAlign: 'center', fontFamily: 'Inter-SemiBold', fontSize: 11, color: COLORS.lightMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: `${100 / 7}%` as string, aspectRatio: 0.92, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  dayCellMuted: { opacity: 0.35 },
  dayCellToday: { backgroundColor: COLORS.blueSoft },
  dayCellSelected: { backgroundColor: COLORS.paleBlue, borderWidth: 1.5, borderColor: COLORS.blue },
  dayNumber: { fontFamily: 'Inter-Medium', fontSize: 13, color: COLORS.text },
  dayNumberMuted: { color: COLORS.lightMuted },
  dayNumberToday: { fontFamily: 'Inter-Bold', color: COLORS.blueDark },
  dotRow: { flexDirection: 'row', gap: 2, marginTop: 2, alignItems: 'center' },
  dot: { width: 5, height: 5, borderRadius: 3 },
  dotMeal: { backgroundColor: '#e8a33d' },
  dotTask: { backgroundColor: COLORS.blue },
  dotEvent: { backgroundColor: '#53b98f' },
  dotChild: { width: 6, height: 6 },
  legend: { flexDirection: 'row', gap: 14, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendText: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.muted },
  childRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  childChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: COLORS.background, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6,
  },
  childDot: { width: 9, height: 9, borderRadius: 5 },
  childChipText: { fontFamily: 'Inter-Medium', fontSize: 12, color: COLORS.text },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.35)' },
  modalBackdropTouch: { flex: 1 },
  sheet: {
    backgroundColor: COLORS.white, borderTopLeftRadius: 22, borderTopRightRadius: 22,
    paddingHorizontal: 18, paddingTop: 10, paddingBottom: 28, maxHeight: '72%',
  },
  sheetHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.border, marginBottom: 12 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sheetTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sheetTitle: { fontFamily: 'Nunito-Bold', fontSize: 18, color: COLORS.text },
  sheetBody: { flexGrow: 0 },
  section: { marginTop: 8 },
  sectionLabel: { fontFamily: 'Inter-SemiBold', fontSize: 10, letterSpacing: 1, color: COLORS.lightMuted, marginBottom: 4 },
  itemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  itemIcon: {
    width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginRight: 10,
  },
  mealIcon: { backgroundColor: '#fdf1dc' },
  eventDot: { width: 10, height: 10, borderRadius: 5 },
  itemName: { flex: 1, fontFamily: 'Inter-Medium', fontSize: 14, color: COLORS.text },
  itemMeta: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.muted, marginLeft: 8 },
  emptyDay: { alignItems: 'center', paddingVertical: 30 },
  emptyDayText: { fontFamily: 'Inter-Regular', fontSize: 13, color: COLORS.muted },
});
