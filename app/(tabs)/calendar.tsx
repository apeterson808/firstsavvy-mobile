import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AlertCircle,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flag,
  Pencil,
  Plane,
  Plus,
  Trash2,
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
  description: string | null;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
  all_day: boolean | null;
  assigned_to_child_id: string | null;
  color: string | null;
  trip_id: string | null;
}

interface MealEntry {
  id: string;
  recipe_id: string | null;
  custom_meal_name: string | null;
  meal_type: string | null;
  scheduled_date: string;
}

interface TripRow {
  id: string;
  name: string | null;
  destination: string | null;
  start_date: string;
  end_date: string;
  status: string | null;
  stars_enabled: boolean | null;
  color: string | null;
  notes: string | null;
}

interface TripParticipant {
  id: string;
  trip_id: string;
  child_profile_id: string;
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

interface Recipe {
  id: string;
  name: string;
  meal_type: string | null;
}

const CHILD_COLOR_PALETTE = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];
const DOW_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MEAL_ORDER = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
const EVENT_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#06b6d4', '#84cc16', '#64748b'];

const RING_MEAL = '#f59e0b';
const RING_EVENT = '#fb7185';
const RING_TASK = '#8b5cf6';
const RING_SELECTED = COLORS.blue;
const RING_TRACK = '#e3eaf1';

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function todayStart(): Date {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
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
  const today = todayStart();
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

function capitalize(value: string): string {
  return value.replace(/^\w/, (c) => c.toUpperCase());
}

function isValidDateInput(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00`);
  return !Number.isNaN(parsed.getTime());
}

interface DayCell {
  key: string;
  date: Date;
  inMonth: boolean;
  isToday: boolean;
  rings: string[];
}

function DayRings({ colors, selected, muted, number }: { colors: string[]; selected: boolean; muted: boolean; number: number }) {
  const ringColors = colors.length > 0 ? colors.slice(0, 3) : selected ? [RING_SELECTED] : [];
  return (
    <View style={styles.ringWrap}>
      <View style={[styles.dayCircle, muted && styles.dayCircleMuted]} />
      {ringColors.map((color, index) => {
        const radius = 20 - index * 3.5;
        return (
          <View
            key={index}
            style={[
              styles.ring,
              {
                width: radius * 2,
                height: radius * 2,
                borderRadius: radius,
                borderColor: selected && colors.length === 0 ? RING_SELECTED : color,
                opacity: muted ? 0.4 : 1,
              },
            ]}
          />
        );
      })}
      <Text style={[styles.dayNumber, muted && styles.dayNumberMuted]}>{number}</Text>
    </View>
  );
}

interface ConfirmTarget {
  kind: 'event' | 'meal' | 'trip';
  id: string;
  title: string;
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
  const [selectedDate, setSelectedDate] = useState<Date>(() => todayStart());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [tripParticipants, setTripParticipants] = useState<TripParticipant[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [assignments, setAssignments] = useState<TaskAssignment[]>([]);
  const [children, setChildren] = useState<ChildProfile[]>([]);
  const [childColors, setChildColors] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [eventSheet, setEventSheet] = useState<{ open: boolean; event: CalendarEvent | null; trip: TripRow | null; tripPreset: boolean }>({
    open: false,
    event: null,
    trip: null,
    tripPreset: false,
  });
  const [mealSheet, setMealSheet] = useState<{ open: boolean; meal: MealEntry | null }>({ open: false, meal: null });
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    if (!profileId) return;
    setError(null);
    const [eventRes, mealRes, tripRes, participantRes, taskRes, assignmentRes, childRes, prefRes] = await Promise.all([
      supabase
        .from('calendar_events')
        .select('id, title, description, event_date, start_time, end_time, all_day, assigned_to_child_id, color, trip_id')
        .eq('profile_id', profileId)
        .gte('event_date', monthRange.start)
        .lte('event_date', monthRange.end)
        .order('event_date')
        .order('start_time', { ascending: true, nullsFirst: true }),
      supabase
        .from('meal_plan_entries')
        .select('id, recipe_id, custom_meal_name, meal_type, scheduled_date')
        .eq('profile_id', profileId)
        .gte('scheduled_date', monthRange.start)
        .lte('scheduled_date', monthRange.end)
        .order('scheduled_date'),
      supabase
        .from('trips')
        .select('id, name, destination, start_date, end_date, status, stars_enabled, color, notes')
        .eq('profile_id', profileId)
        .order('start_date', { ascending: false }),
      supabase.from('trip_participants').select('id, trip_id, child_profile_id'),
      supabase
        .from('tasks')
        .select('id, title, due_date, reset_mode, frequency, points_value')
        .eq('profile_id', profileId)
        .eq('is_active', true),
      supabase.from('task_assignments').select('task_id, child_profile_id').eq('is_active', true),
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

    if (eventRes.error || mealRes.error || tripRes.error || taskRes.error || childRes.error) {
      setError('We could not load your calendar. Pull down to refresh.');
    } else {
      setError(null);
      setEvents((eventRes.data ?? []) as CalendarEvent[]);
      setMeals((mealRes.data ?? []) as MealEntry[]);
      setTrips((tripRes.data ?? []) as TripRow[]);
      setTripParticipants((participantRes.data ?? []) as TripParticipant[]);
      setTasks((taskRes.data ?? []) as TaskRow[]);
      setAssignments((assignmentRes.data ?? []) as TaskAssignment[]);
      const childRows = (childRes.data ?? []) as ChildProfile[];
      setChildren(childRows);
      setChildColors(assignChildColors(childRows, ((prefRes.data as CalendarPreferences | null)?.child_colors) ?? null));
    }
    setRefreshing(false);
  }, [monthRange, profileId]);

  useEffect(() => {
    void load();
  }, [load, refreshVersion]);

  const grid: DayCell[] = useMemo(() => {
    const { start } = monthRange;
    const startDate = new Date(`${start}T00:00:00`);
    const todayKey = dateKey(todayStart());
    const cells: DayCell[] = [];
    for (let index = 0; index < 42; index += 1) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + index);
      const key = dateKey(date);
      const rings: string[] = [];
      if (meals.some((meal) => meal.scheduled_date === key)) rings.push(RING_MEAL);
      if (events.some((event) => event.event_date === key)) rings.push(RING_EVENT);
      if (tasks.some((task) => taskAppearsOnDay(task, date))) rings.push(RING_TASK);
      cells.push({ key, date, inMonth: date.getMonth() === currentMonth.getMonth(), isToday: key === todayKey, rings });
    }
    return cells;
  }, [currentMonth, events, meals, monthRange, tasks]);

  const selectedKey = dateKey(selectedDate);
  const selectedEvents = useMemo(
    () => events.filter((event) => event.event_date === selectedKey && !event.trip_id),
    [events, selectedKey],
  );
  const selectedMeals = useMemo(() => {
    return MEAL_ORDER.map((mealType) => meals.find((meal) => meal.scheduled_date === selectedKey && (meal.meal_type ?? 'dinner') === mealType))
      .filter((meal): meal is MealEntry => meal !== undefined);
  }, [meals, selectedKey]);
  const selectedTrips = useMemo(
    () => trips.filter((trip) => trip.start_date <= selectedKey && trip.end_date >= selectedKey),
    [trips, selectedKey],
  );
  const selectedTasks = useMemo(() => tasks.filter((task) => taskAppearsOnDay(task, selectedDate)), [selectedDate, tasks]);

  const childName = (childId: string | null): string | null => {
    if (!childId) return null;
    const child = children.find((row) => row.id === childId);
    return child?.display_name ?? child?.child_name ?? null;
  };

  const tripParticipantsLabel = (tripId: string): string => {
    const ids = tripParticipants.filter((row) => row.trip_id === tripId).map((row) => row.child_profile_id);
    if (ids.length === 0 || ids.length === children.length) return 'Whole family';
    return ids.map((id) => childName(id)).filter((name): name is string => name !== null).join(', ');
  };

  const monthLabel = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const dayHasContent = selectedMeals.length > 0 || selectedEvents.length > 0 || selectedTrips.length > 0 || selectedTasks.length > 0;

  function changeMonth(delta: number): void {
    setCurrentMonth((current) => new Date(current.getFullYear(), current.getMonth() + delta, 1));
  }

  function changeSelectedDay(delta: number): void {
    setSelectedDate((current) => {
      const next = new Date(current);
      next.setDate(current.getDate() + delta);
      setCurrentMonth(new Date(next.getFullYear(), next.getMonth(), 1));
      return next;
    });
  }

  async function handleDelete(): Promise<void> {
    if (!confirmTarget || !profileId) return;
    setDeleting(true);
    let dbError: string | null = null;
    if (confirmTarget.kind === 'event') {
      const { error: deleteError } = await supabase.from('calendar_events').delete().eq('id', confirmTarget.id).eq('profile_id', profileId);
      dbError = deleteError?.message ?? null;
    } else if (confirmTarget.kind === 'meal') {
      const { error: deleteError } = await supabase.from('meal_plan_entries').delete().eq('id', confirmTarget.id).eq('profile_id', profileId);
      dbError = deleteError?.message ?? null;
    } else {
      const { error: deleteError } = await supabase.from('trips').delete().eq('id', confirmTarget.id).eq('profile_id', profileId);
      dbError = deleteError?.message ?? null;
    }
    setDeleting(false);
    if (dbError) {
      setError('We could not delete that item. Please try again.');
      setConfirmTarget(null);
      return;
    }
    setConfirmTarget(null);
    await load();
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <LinearGradient
        colors={['#dce8f5', '#eef1f6', '#e4eaf2']}
        start={{ x: 0.8, y: 0 }}
        end={{ x: 0.2, y: 1 }}
        style={styles.gradient}
      >
      <HouseholdHeader displayName={displayName} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={COLORS.blue} />}
      >
        {error && (
          <View style={styles.errorCard}>
            <AlertCircle size={18} color={COLORS.red} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={[styles.card, styles.calendarCard]}>
          <View style={styles.monthRow}>
            <TouchableOpacity style={styles.monthArrow} onPress={() => changeMonth(-1)} accessibilityLabel="Previous month">
              <ChevronLeft size={18} color={COLORS.blueDark} />
            </TouchableOpacity>
            <View style={styles.monthTitleWrap}>
              <Text style={styles.monthLabel}>{monthLabel}</Text>
              <ChevronDown size={16} color={COLORS.text} />
            </View>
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
                style={[styles.dayCell, !cell.inMonth && styles.dayCellMuted]}
                onPress={() => setSelectedDate(cell.date)}
                activeOpacity={0.7}
              >
                <DayRings colors={cell.rings} selected={selectedKey === cell.key} muted={!cell.inMonth} number={cell.date.getDate()} />
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.legend}>
            <View style={styles.legendItem}><View style={[styles.ringSample, { borderColor: RING_MEAL }]} /><Text style={styles.legendText}>Meals</Text></View>
            <View style={styles.legendItem}><View style={[styles.ringSample, { borderColor: RING_EVENT }]} /><Text style={styles.legendText}>Events</Text></View>
            <View style={styles.legendItem}><View style={[styles.ringSample, { borderColor: RING_TASK }]} /><Text style={styles.legendText}>Tasks</Text></View>
          </View>
        </View>

        <View style={[styles.card, styles.contentPanel]}>
          <View style={styles.contentTitleRow}>
            <Text style={styles.contentTitle}>Calendar</Text>
            <TouchableOpacity onPress={() => setMealSheet({ open: true, meal: null })}>
              <Text style={styles.viewAllText}>Plan a meal →</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.dayStrip}>
            <TouchableOpacity style={styles.monthArrow} onPress={() => changeSelectedDay(-1)} accessibilityLabel="Previous day">
              <ChevronLeft size={18} color={COLORS.blueDark} />
            </TouchableOpacity>
            <View style={styles.dayStripCenter}>
              <TouchableOpacity
                onPress={() => {
                  setSelectedDate(todayStart());
                  setCurrentMonth(new Date(todayStart().getFullYear(), todayStart().getMonth(), 1));
                }}
              >
                <Text style={styles.todayLabel}>TODAY</Text>
              </TouchableOpacity>
              <Text style={styles.dayStripLabel}>
                {selectedDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
              </Text>
            </View>
            <TouchableOpacity style={styles.monthArrow} onPress={() => changeSelectedDay(1)} accessibilityLabel="Next day">
              <ChevronRight size={18} color={COLORS.blueDark} />
            </TouchableOpacity>
          </View>

          {selectedMeals.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionLabel}>MEALS</Text>
                <TouchableOpacity
                  style={styles.addSmall}
                  onPress={() => setMealSheet({ open: true, meal: null })}
                >
                  <Plus size={13} color={COLORS.blueDark} />
                  <Text style={styles.addSmallText}>Add</Text>
                </TouchableOpacity>
              </View>
              {selectedMeals.map((meal) => (
                <View key={meal.id} style={styles.itemCard}>
                  <View style={styles.mealIcon}><Utensils size={14} color="#c07f1d" /></View>
                  <View style={styles.itemBody}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {meal.custom_meal_name || `${capitalize(meal.meal_type ?? 'meal')} (recipe)`}
                    </Text>
                    <Text style={styles.itemMeta}>{capitalize(meal.meal_type ?? 'meal')}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => setMealSheet({ open: true, meal })}
                    accessibilityLabel="Edit meal"
                  >
                    <Pencil size={15} color={COLORS.muted} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => setConfirmTarget({ kind: 'meal', id: meal.id, title: meal.custom_meal_name || capitalize(meal.meal_type ?? 'Meal') })}
                    accessibilityLabel="Delete meal"
                  >
                    <Trash2 size={15} color={COLORS.red} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          <View style={styles.inlineActionRow}>
            <TouchableOpacity
              style={[styles.actionButton, styles.actionCoral]}
              onPress={() => setEventSheet({ open: true, event: null, trip: null, tripPreset: false })}
            >
              <CalendarPlus size={17} color="#ffffff" />
              <Text style={styles.actionButtonText}>Create an event</Text>
            </TouchableOpacity>
          </View>

          {selectedEvents.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionLabel}>EVENTS</Text>
                <TouchableOpacity
                  style={styles.addSmall}
                  onPress={() => setEventSheet({ open: true, event: null, trip: null, tripPreset: false })}
                >
                  <Plus size={13} color={COLORS.blueDark} />
                  <Text style={styles.addSmallText}>Add</Text>
                </TouchableOpacity>
              </View>
              {selectedEvents.map((event) => {
                const child = childName(event.assigned_to_child_id);
                const time = event.all_day === false && event.start_time ? formatTime(event.start_time) : 'All day';
                return (
                  <View key={event.id} style={styles.itemCard}>
                    <View style={[styles.eventIcon, { backgroundColor: (event.color ?? COLORS.blue) + '22' }]}>
                      <View style={[styles.eventDot, { backgroundColor: event.color ?? COLORS.blue }]} />
                    </View>
                    <View style={styles.itemBody}>
                      <Text style={styles.itemName} numberOfLines={1}>{event.title || 'Event'}</Text>
                      <Text style={styles.itemMeta}>{[time, child].filter(Boolean).join(' · ')}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.iconButton}
                      onPress={() => setEventSheet({ open: true, event, trip: null, tripPreset: false })}
                      accessibilityLabel="Edit event"
                    >
                      <Pencil size={15} color={COLORS.muted} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.iconButton}
                      onPress={() => setConfirmTarget({ kind: 'event', id: event.id, title: event.title || 'this event' })}
                      accessibilityLabel="Delete event"
                    >
                      <Trash2 size={15} color={COLORS.red} />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}

          <View style={styles.inlineActionRow}>
            <TouchableOpacity
              style={[styles.actionButton, styles.actionAmber]}
              onPress={() => setEventSheet({ open: true, event: null, trip: null, tripPreset: true })}
            >
              <Plane size={17} color="#ffffff" />
              <Text style={styles.actionButtonText}>Trips</Text>
            </TouchableOpacity>
          </View>

          {selectedTrips.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionLabel}>TRIPS</Text>
              </View>
              {selectedTrips.map((trip) => (
                <View key={trip.id} style={styles.itemCard}>
                  <View style={[styles.eventIcon, { backgroundColor: (trip.color ?? '#f59e0b') + '22' }]}>
                    <Plane size={14} color={trip.color ?? '#f59e0b'} />
                  </View>
                  <View style={styles.itemBody}>
                    <Text style={styles.itemName} numberOfLines={1}>{trip.name || 'Trip'}</Text>
                    <Text style={styles.itemMeta} numberOfLines={1}>
                      {[
                        `${trip.start_date.slice(5)} – ${trip.end_date.slice(5)}`,
                        trip.destination,
                        tripParticipantsLabel(trip.id),
                      ].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => setEventSheet({ open: true, event: null, trip, tripPreset: true })}
                    accessibilityLabel="Edit trip"
                  >
                    <Pencil size={15} color={COLORS.muted} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => setConfirmTarget({ kind: 'trip', id: trip.id, title: trip.name || 'this trip' })}
                    accessibilityLabel="Delete trip"
                  >
                    <Trash2 size={15} color={COLORS.red} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          {selectedTasks.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionLabel}>TASKS</Text>
              </View>
              {selectedTasks.map((task) => {
                const names = assignments
                  .filter((assignment) => assignment.task_id === task.id)
                  .map((assignment) => childName(assignment.child_profile_id))
                  .filter((name): name is string => name !== null);
                return (
                  <View key={task.id} style={styles.itemCard}>
                    <View style={[styles.eventIcon, { backgroundColor: (childColors[assignments.find((a) => a.task_id === task.id)?.child_profile_id ?? ''] ?? COLORS.blue) + '22' }]}>
                      <Flag size={14} color={childColors[assignments.find((a) => a.task_id === task.id)?.child_profile_id ?? ''] ?? COLORS.blue} />
                    </View>
                    <View style={styles.itemBody}>
                      <Text style={styles.itemName} numberOfLines={1}>{task.title ?? 'Task'}</Text>
                      <Text style={styles.itemMeta} numberOfLines={1}>{names.join(', ') || (task.points_value ? `${task.points_value} stars` : '')}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {!dayHasContent && (
            <View style={styles.emptyDay}>
              <Text style={styles.emptyDayText}>Nothing planned for this day yet.</Text>
            </View>
          )}
        </View>

      </ScrollView>
      </LinearGradient>

      <EventTripSheet
        visible={eventSheet.open}
        onClose={() => setEventSheet((current) => ({ ...current, open: false }))}
        event={eventSheet.event}
        trip={eventSheet.trip}
        tripPreset={eventSheet.tripPreset}
        defaultDate={selectedKey}
        children_={children}
        profileId={profileId}
        onSaved={() => { setEventSheet((current) => ({ ...current, open: false })); void load(); }}
        onRequestDelete={() => {
          const target = eventSheet.trip
            ? { kind: 'trip' as const, id: eventSheet.trip.id, title: eventSheet.trip.name || 'this trip' }
            : eventSheet.event
              ? { kind: 'event' as const, id: eventSheet.event.id, title: eventSheet.event.title || 'this event' }
              : null;
          setEventSheet((current) => ({ ...current, open: false }));
          if (target) setConfirmTarget(target);
        }}
      />

      <MealSheet
        visible={mealSheet.open}
        onClose={() => setMealSheet((current) => ({ ...current, open: false }))}
        meal={mealSheet.meal}
        defaultDate={selectedKey}
        profileId={profileId}
        onSaved={() => { setMealSheet((current) => ({ ...current, open: false })); void load(); }}
      />

      <Modal visible={confirmTarget !== null} transparent animationType="fade" onRequestClose={() => setConfirmTarget(null)}>
        <View style={styles.modalBackdrop}>
          <Pressable style={styles.modalBackdropTouch} onPress={() => setConfirmTarget(null)} />
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Delete {confirmTarget?.kind === 'trip' ? 'trip' : confirmTarget?.kind === 'meal' ? 'meal' : 'event'}?</Text>
            <Text style={styles.confirmText}>
              This will remove “{confirmTarget?.title}”
              {confirmTarget?.kind === 'trip' ? ' and its days on the calendar' : ''} for your whole family. This cannot be undone.
            </Text>
            <View style={styles.confirmButtons}>
              <TouchableOpacity style={[styles.confirmButton, styles.confirmCancel]} onPress={() => setConfirmTarget(null)}>
                <Text style={styles.confirmCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.confirmButton, styles.confirmDelete]} onPress={() => void handleDelete()} disabled={deleting}>
                <Text style={styles.confirmDeleteText}>{deleting ? 'Deleting…' : 'Delete'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

interface EventTripSheetProps {
  visible: boolean;
  onClose: () => void;
  event: CalendarEvent | null;
  trip: TripRow | null;
  tripPreset: boolean;
  defaultDate: string;
  children_: ChildProfile[];
  profileId: string | null;
  onSaved: () => void;
  onRequestDelete: () => void;
}

function EventTripSheet({ visible, onClose, event, trip, tripPreset, defaultDate, children_, profileId, onSaved, onRequestDelete }: EventTripSheetProps) {
  const editing = event !== null || trip !== null;
  const [isTrip, setIsTrip] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [eventDate, setEventDate] = useState(defaultDate);
  const [allDay, setAllDay] = useState(true);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [assignedChild, setAssignedChild] = useState<string>('none');
  const [color, setColor] = useState('#3b82f6');
  const [destination, setDestination] = useState('');
  const [tripStart, setTripStart] = useState(defaultDate);
  const [tripEnd, setTripEnd] = useState(defaultDate);
  const [participants, setParticipants] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setSaveError(null);
    if (trip) {
      setIsTrip(true);
      setTitle(trip.name ?? '');
      setNotes(trip.notes ?? '');
      setDestination(trip.destination ?? '');
      setTripStart(trip.start_date);
      setTripEnd(trip.end_date);
      setColor(trip.color ?? '#f59e0b');
      setParticipants([]);
      setAssignedChild('none');
    } else if (event) {
      setIsTrip(false);
      setTitle(event.title ?? '');
      setNotes(event.description ?? '');
      setEventDate(event.event_date);
      setAllDay(event.all_day !== false);
      setStartTime(event.start_time ?? '');
      setEndTime(event.end_time ?? '');
      setAssignedChild(event.assigned_to_child_id ?? 'none');
      setColor(event.color ?? '#3b82f6');
    } else {
      setIsTrip(tripPreset);
      setTitle('');
      setNotes('');
      setEventDate(defaultDate);
      setAllDay(true);
      setStartTime('');
      setEndTime('');
      setAssignedChild('none');
      setColor(tripPreset ? '#f59e0b' : '#3b82f6');
      setDestination('');
      setTripStart(defaultDate);
      setTripEnd(defaultDate);
      setParticipants(children_.map((child) => child.id));
    }
  }, [visible, event, trip, tripPreset, defaultDate, children_]);

  function toggleParticipant(childId: string): void {
    setParticipants((current) => (current.includes(childId) ? current.filter((id) => id !== childId) : [...current, childId]));
  }

  function shiftTripEnd(nextStart: string): void {
    setTripStart(nextStart);
    if (tripEnd && nextStart > tripEnd) setTripEnd(nextStart);
  }

  async function generateTripEvents(newTripId: string): Promise<void> {
    const start = new Date(`${tripStart}T00:00:00`);
    const end = new Date(`${tripEnd}T00:00:00`);
    const rows: Record<string, unknown>[] = [];
    for (let day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
      rows.push({
        profile_id: profileId,
        title: title.trim(),
        description: destination.trim() ? `Trip to ${destination.trim()}` : '',
        event_date: dateKey(day),
        all_day: true,
        start_time: null,
        end_time: null,
        assigned_to_child_id: null,
        color,
        icon: 'Plane',
        trip_id: newTripId,
      });
    }
    if (rows.length > 0) {
      const { error: insertError } = await supabase.from('calendar_events').insert(rows);
      if (insertError) throw insertError;
    }
  }

  async function handleSave(): Promise<void> {
    if (!profileId) {
      setSaveError('No profile selected.');
      return;
    }
    if (!title.trim()) {
      setSaveError('Please give it a name.');
      return;
    }
    if (isTrip) {
      if (!isValidDateInput(tripStart) || !isValidDateInput(tripEnd)) {
        setSaveError('Enter trip dates as YYYY-MM-DD.');
        return;
      }
      if (tripEnd < tripStart) {
        setSaveError('The end date must be on or after the start date.');
        return;
      }
    } else if (!isValidDateInput(eventDate)) {
      setSaveError('Enter the date as YYYY-MM-DD.');
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      if (isTrip) {
        const payload = {
          name: title.trim(),
          destination: destination.trim() || null,
          start_date: tripStart,
          end_date: tripEnd,
          color,
          notes: notes.trim() || null,
          stars_enabled: true,
        };
        if (trip) {
          const { error: updateError } = await supabase.from('trips').update(payload).eq('id', trip.id).eq('profile_id', profileId);
          if (updateError) throw updateError;
          const { error: partDeleteError } = await supabase.from('trip_participants').delete().eq('trip_id', trip.id);
          if (partDeleteError) throw partDeleteError;
          if (participants.length > 0) {
            const { error: partInsertError } = await supabase
              .from('trip_participants')
              .insert(participants.map((childId) => ({ trip_id: trip.id, child_profile_id: childId })));
            if (partInsertError) throw partInsertError;
          }
          const { error: eventDeleteError } = await supabase.from('calendar_events').delete().eq('trip_id', trip.id);
          if (eventDeleteError) throw eventDeleteError;
          await generateTripEvents(trip.id);
        } else {
          const { data: inserted, error: insertError } = await supabase
            .from('trips')
            .insert({ profile_id: profileId, status: 'active', ...payload })
            .select('id')
            .single();
          if (insertError) throw insertError;
          if (participants.length > 0) {
            const { error: partInsertError } = await supabase
              .from('trip_participants')
              .insert(participants.map((childId) => ({ trip_id: inserted.id, child_profile_id: childId })));
            if (partInsertError) throw partInsertError;
          }
          await generateTripEvents(inserted.id);
        }
      } else {
        const payload = {
          title: title.trim(),
          description: notes.trim(),
          event_date: eventDate,
          all_day: allDay,
          start_time: !allDay && startTime ? startTime : null,
          end_time: !allDay && endTime ? endTime : null,
          assigned_to_child_id: assignedChild === 'none' ? null : assignedChild,
          color,
        };
        if (event) {
          const { error: updateError } = await supabase.from('calendar_events').update(payload).eq('id', event.id).eq('profile_id', profileId);
          if (updateError) throw updateError;
        } else {
          const { error: insertError } = await supabase.from('calendar_events').insert({ profile_id: profileId, ...payload });
          if (insertError) throw insertError;
        }
      }
      onSaved();
    } catch {
      setSaveError('We could not save that. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  const canSave = title.trim().length > 0 && (isTrip ? isValidDateInput(tripStart) && isValidDateInput(tripEnd) : isValidDateInput(eventDate));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={styles.modalBackdropTouch} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>
              {editing ? (isTrip ? 'Edit trip' : 'Edit event') : isTrip ? 'New trip' : 'New event'}
            </Text>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close">
              <X size={19} color={COLORS.muted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.sheetBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {!editing && children_.length > 0 && (
              <View style={styles.tripToggleCard}>
                <View style={styles.tripToggleTextWrap}>
                  <Text style={styles.tripToggleTitle}>This is a trip</Text>
                  <Text style={styles.tripToggleSubtitle}>Multi-day · appears on every day</Text>
                </View>
                <Switch value={isTrip} onValueChange={(value) => { setIsTrip(value); setColor(value ? '#f59e0b' : '#3b82f6'); }} />
              </View>
            )}

            <Text style={styles.fieldLabel}>{isTrip ? 'Trip name' : 'Event name'}</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder={isTrip ? 'e.g. Beach vacation' : 'e.g. Dentist appointment'}
              placeholderTextColor={COLORS.lightMuted}
            />

            {isTrip && (
              <>
                <Text style={styles.fieldLabel}>Destination</Text>
                <TextInput
                  style={styles.input}
                  value={destination}
                  onChangeText={setDestination}
                  placeholder="e.g. Grandma's house"
                  placeholderTextColor={COLORS.lightMuted}
                />
              </>
            )}

            {isTrip ? (
              <View style={styles.rowTwo}>
                <View style={styles.rowTwoItem}>
                  <Text style={styles.fieldLabel}>Start date</Text>
                  <TextInput style={styles.input} value={tripStart} onChangeText={shiftTripEnd} placeholder="YYYY-MM-DD" placeholderTextColor={COLORS.lightMuted} />
                </View>
                <View style={styles.rowTwoItem}>
                  <Text style={styles.fieldLabel}>End date</Text>
                  <TextInput style={styles.input} value={tripEnd} onChangeText={setTripEnd} placeholder="YYYY-MM-DD" placeholderTextColor={COLORS.lightMuted} />
                </View>
              </View>
            ) : (
              <>
                <Text style={styles.fieldLabel}>Date</Text>
                <TextInput style={styles.input} value={eventDate} onChangeText={setEventDate} placeholder="YYYY-MM-DD" placeholderTextColor={COLORS.lightMuted} />
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>All day</Text>
                  <Switch value={allDay} onValueChange={setAllDay} />
                </View>
                {!allDay && (
                  <View style={styles.rowTwo}>
                    <View style={styles.rowTwoItem}>
                      <Text style={styles.fieldLabel}>Start time</Text>
                      <TextInput style={styles.input} value={startTime} onChangeText={setStartTime} placeholder="HH:MM" placeholderTextColor={COLORS.lightMuted} />
                    </View>
                    <View style={styles.rowTwoItem}>
                      <Text style={styles.fieldLabel}>End time</Text>
                      <TextInput style={styles.input} value={endTime} onChangeText={setEndTime} placeholder="HH:MM" placeholderTextColor={COLORS.lightMuted} />
                    </View>
                  </View>
                )}
                {children_.length > 0 && (
                  <>
                    <Text style={styles.fieldLabel}>Who is it for</Text>
                    <View style={styles.chipRow}>
                      <TouchableOpacity
                        style={[styles.chip, assignedChild === 'none' && styles.chipSelected]}
                        onPress={() => setAssignedChild('none')}
                      >
                        <Text style={[styles.chipText, assignedChild === 'none' && styles.chipTextSelected]}>Whole family</Text>
                      </TouchableOpacity>
                      {children_.map((child) => (
                        <TouchableOpacity
                          key={child.id}
                          style={[styles.chip, assignedChild === child.id && styles.chipSelected]}
                          onPress={() => setAssignedChild(child.id)}
                        >
                          <Text style={[styles.chipText, assignedChild === child.id && styles.chipTextSelected]}>
                            {child.display_name ?? child.child_name ?? 'Child'}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </>
                )}
              </>
            )}

            {isTrip && children_.length > 0 && (
              <>
                <Text style={styles.fieldLabel}>Who is going</Text>
                <View style={styles.chipRow}>
                  {children_.map((child) => {
                    const selected = participants.includes(child.id);
                    return (
                      <TouchableOpacity key={child.id} style={[styles.chip, selected && styles.chipAmber]} onPress={() => toggleParticipant(child.id)}>
                        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{child.display_name ?? child.child_name ?? 'Child'}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            <Text style={styles.fieldLabel}>Color</Text>
            <View style={styles.chipRow}>
              {EVENT_COLORS.map((value) => (
                <TouchableOpacity
                  key={value}
                  style={[styles.colorDot, { backgroundColor: value }, color === value && styles.colorDotSelected]}
                  onPress={() => setColor(value)}
                  accessibilityLabel={`Color ${value}`}
                />
              ))}
            </View>

            <Text style={styles.fieldLabel}>Notes</Text>
            <TextInput
              style={[styles.input, styles.notesInput]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Any additional details…"
              placeholderTextColor={COLORS.lightMuted}
              multiline
            />

            {saveError && <Text style={styles.saveError}>{saveError}</Text>}

            <View style={styles.sheetButtons}>
              {editing && (
                <TouchableOpacity
                  style={[styles.sheetButton, styles.sheetButtonDelete]}
                  onPress={onRequestDelete}
                >
                  <Text style={styles.sheetButtonDeleteText}>Delete</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={[styles.sheetButton, styles.sheetButtonSave]} onPress={() => void handleSave()} disabled={saving || !canSave}>
                <Text style={styles.sheetButtonSaveText}>{saving ? 'Saving…' : editing ? 'Save' : 'Add'}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

interface MealSheetProps {
  visible: boolean;
  onClose: () => void;
  meal: MealEntry | null;
  defaultDate: string;
  profileId: string | null;
  onSaved: () => void;
}

function MealSheet({ visible, onClose, meal, defaultDate, profileId, onSaved }: MealSheetProps) {
  const [date, setDate] = useState(defaultDate);
  const [mealType, setMealType] = useState<string>('dinner');
  const [name, setName] = useState('');
  const [recipeId, setRecipeId] = useState<string | null>(null);
  const [recipeQuery, setRecipeQuery] = useState('');
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setSaveError(null);
    setRecipeQuery('');
    setRecipes([]);
    if (meal) {
      setDate(meal.scheduled_date);
      setMealType(meal.meal_type ?? 'dinner');
      setName(meal.custom_meal_name ?? '');
      setRecipeId(meal.recipe_id);
    } else {
      setDate(defaultDate);
      setMealType('dinner');
      setName('');
      setRecipeId(null);
    }
  }, [visible, meal, defaultDate]);

  useEffect(() => {
    if (!visible || recipeQuery.trim().length < 2 || !profileId) {
      setRecipes([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from('meal_recipes')
        .select('id, name, meal_type')
        .eq('profile_id', profileId)
        .eq('is_active', true)
        .ilike('name', `%${recipeQuery.trim()}%`)
        .limit(6);
      if (!cancelled) setRecipes((data ?? []) as Recipe[]);
    })();
    return () => { cancelled = true; };
  }, [recipeQuery, visible, profileId]);

  async function handleSave(): Promise<void> {
    if (!profileId) {
      setSaveError('No profile selected.');
      return;
    }
    if (!isValidDateInput(date)) {
      setSaveError('Enter the date as YYYY-MM-DD.');
      return;
    }
    if (!name.trim() && !recipeId) {
      setSaveError('Add a meal name or pick a recipe.');
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const payload = {
        recipe_id: recipeId,
        custom_meal_name: name.trim(),
        scheduled_date: date,
        meal_type: mealType,
      };
      if (meal) {
        const { error: updateError } = await supabase.from('meal_plan_entries').update(payload).eq('id', meal.id).eq('profile_id', profileId);
        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase.from('meal_plan_entries').insert({ profile_id: profileId, ...payload });
        if (insertError) throw insertError;
      }
      onSaved();
    } catch {
      setSaveError('We could not save that meal. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <Pressable style={styles.modalBackdropTouch} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{meal ? 'Edit meal' : 'Plan a meal'}</Text>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close">
              <X size={19} color={COLORS.muted} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.sheetBody} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Text style={styles.fieldLabel}>Date</Text>
            <TextInput style={styles.input} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor={COLORS.lightMuted} />

            <Text style={styles.fieldLabel}>Meal</Text>
            <View style={styles.chipRow}>
              {MEAL_ORDER.map((type) => (
                <TouchableOpacity key={type} style={[styles.chip, mealType === type && styles.chipSelected]} onPress={() => setMealType(type)}>
                  <Text style={[styles.chipText, mealType === type && styles.chipTextSelected]}>{capitalize(type)}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Meal name</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={(value) => { setName(value); setRecipeId(null); }}
              placeholder="e.g. Spaghetti night"
              placeholderTextColor={COLORS.lightMuted}
            />

            <Text style={styles.fieldLabel}>Or search recipes</Text>
            <TextInput
              style={styles.input}
              value={recipeQuery}
              onChangeText={setRecipeQuery}
              placeholder="Start typing a recipe name…"
              placeholderTextColor={COLORS.lightMuted}
            />
            {recipes.map((recipe) => (
              <TouchableOpacity
                key={recipe.id}
                style={[styles.recipeRow, recipeId === recipe.id && styles.recipeRowSelected]}
                onPress={() => { setRecipeId(recipe.id); setName(recipe.name); }}
              >
                <Text style={styles.recipeName} numberOfLines={1}>{recipe.name}</Text>
                {recipe.meal_type && <Text style={styles.recipeMeta}>{capitalize(recipe.meal_type)}</Text>}
              </TouchableOpacity>
            ))}

            {saveError && <Text style={styles.saveError}>{saveError}</Text>}

            <View style={styles.sheetButtons}>
              <TouchableOpacity style={[styles.sheetButton, styles.sheetButtonSave]} onPress={() => void handleSave()} disabled={saving}>
                <Text style={styles.sheetButtonSaveText}>{saving ? 'Saving…' : meal ? 'Save' : 'Add meal'}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#e8edf3' },
  gradient: { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 44, gap: 12 },
  errorCard: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.errorSoft,
    borderWidth: 1, borderColor: '#f3c6c8', borderRadius: 14, padding: 12,
  },
  errorText: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, color: COLORS.red },
  card: {
    backgroundColor: COLORS.white, borderRadius: 18, borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)', padding: 15,
  },
  calendarCard: {
    paddingTop: 18, paddingBottom: 18, borderBottomLeftRadius: 34, borderBottomRightRadius: 34,
    shadowColor: '#7d8c9d', shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 3,
  },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13 },
  monthArrow: {
    width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.72)',
    alignItems: 'center', justifyContent: 'center',
  },
  monthTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  monthLabel: { fontFamily: 'Nunito-Bold', fontSize: 17, color: COLORS.text },
  dowRow: { flexDirection: 'row', marginBottom: 5 },
  dowText: { flex: 1, textAlign: 'center', fontFamily: 'Inter-SemiBold', fontSize: 10, color: COLORS.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: `${100 / 7}%` as string, aspectRatio: 0.94, alignItems: 'center', justifyContent: 'center' },
  dayCellMuted: { opacity: 0.48 },
  ringWrap: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  dayCircle: { position: 'absolute', width: 37, height: 37, borderRadius: 19, backgroundColor: COLORS.white },
  dayCircleMuted: { backgroundColor: '#f7f9fb' },
  ring: { position: 'absolute', borderWidth: 2.2, backgroundColor: 'transparent' },
  dayNumber: { fontFamily: 'Inter-Medium', fontSize: 12, color: COLORS.text, zIndex: 1 },
  dayNumberMuted: { color: COLORS.lightMuted },
  legend: { flexDirection: 'row', gap: 16, marginTop: 11, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#edf1f5' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ringSample: { width: 14, height: 14, borderRadius: 8, borderWidth: 2.5 },
  legendText: { fontFamily: 'Inter-Regular', fontSize: 10, color: COLORS.muted },
  contentPanel: { backgroundColor: 'rgba(207,226,238,0.84)', borderWidth: 0, borderRadius: 31, padding: 12, paddingTop: 18 },
  contentTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 9, marginBottom: 11 },
  contentTitle: { fontFamily: 'Nunito-Bold', fontSize: 18, color: COLORS.text },
  viewAllText: { fontFamily: 'Inter-Medium', fontSize: 11, color: COLORS.text },
  dayStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 6 },
  dayStripCenter: { flex: 1, alignItems: 'center' },
  todayLabel: { fontFamily: 'Inter-SemiBold', fontSize: 10, letterSpacing: 0.7, color: '#a2cfe5', textAlign: 'center' },
  dayStripLabel: { textAlign: 'center', fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.muted, marginTop: 1 },
  todayPill: { backgroundColor: COLORS.blueSoft, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  todayPillText: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.blueDark },
  section: { marginTop: 2, marginBottom: 8 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  sectionLabel: { display: 'none', fontFamily: 'Inter-SemiBold', fontSize: 10, letterSpacing: 1, color: COLORS.lightMuted },
  addSmall: { display: 'none', flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 999, backgroundColor: COLORS.blueSoft },
  addSmallText: { fontFamily: 'Inter-SemiBold', fontSize: 11, color: COLORS.blueDark },
  itemCard: {
    flexDirection: 'row', alignItems: 'center', minHeight: 64, backgroundColor: 'rgba(218,235,244,0.92)',
    borderRadius: 14, borderWidth: 0, paddingHorizontal: 11, paddingVertical: 9, marginBottom: 8,
    shadowColor: '#91a9b8', shadowOpacity: 0.12, shadowRadius: 9, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  mealIcon: { display: 'none', width: 30, height: 30, borderRadius: 9, backgroundColor: '#fdf1dc', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  eventIcon: { display: 'none', width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  eventDot: { width: 12, height: 12, borderRadius: 6 },
  itemBody: { flex: 1, minWidth: 0, paddingLeft: 0 },
  itemName: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.text },
  itemMeta: { fontFamily: 'Inter-Regular', fontSize: 11, color: '#718292', marginTop: 2 },
  iconButton: { width: 31, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  emptyDay: { alignItems: 'center', paddingVertical: 18 },
  emptyDayText: { fontFamily: 'Inter-Regular', fontSize: 13, color: COLORS.muted },
  inlineActionRow: { marginVertical: 4 },
  actionRow: { flexDirection: 'column', gap: 10 },
  actionButton: {
    width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: 14, paddingVertical: 10,
  },
  actionCoral: { backgroundColor: '#f97066' },
  actionAmber: { backgroundColor: '#f59e0b' },
  actionButtonText: { fontFamily: 'Nunito-Bold', fontSize: 14, color: '#ffffff' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.35)' },
  modalBackdropTouch: { flex: 1 },
  confirmCard: {
    alignSelf: 'center', width: '86%', backgroundColor: COLORS.white, borderRadius: 18, padding: 18, marginBottom: 40,
  },
  confirmTitle: { fontFamily: 'Nunito-Bold', fontSize: 17, color: COLORS.text, marginBottom: 6 },
  confirmText: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, color: COLORS.muted, marginBottom: 14 },
  confirmButtons: { flexDirection: 'row', gap: 10 },
  confirmButton: { flex: 1, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  confirmCancel: { backgroundColor: COLORS.blueSoft },
  confirmCancelText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.blueDark },
  confirmDelete: { backgroundColor: COLORS.red },
  confirmDeleteText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: '#ffffff' },
  sheet: {
    backgroundColor: COLORS.white, borderTopLeftRadius: 22, borderTopRightRadius: 22,
    paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24, maxHeight: '86%',
  },
  sheetHandle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: COLORS.border, marginBottom: 12 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sheetTitle: { fontFamily: 'Nunito-Bold', fontSize: 18, color: COLORS.text },
  sheetBody: { flexGrow: 0 },
  tripToggleCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10,
    backgroundColor: COLORS.warningSoft, borderWidth: 1, borderColor: '#f2d998', borderRadius: 12, padding: 12, marginBottom: 12,
  },
  tripToggleTextWrap: { flex: 1 },
  tripToggleTitle: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: '#8a5b00' },
  tripToggleSubtitle: { fontFamily: 'Inter-Regular', fontSize: 11, color: '#b98a2e', marginTop: 1 },
  fieldLabel: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: COLORS.muted, marginTop: 12, marginBottom: 6 },
  input: {
    backgroundColor: COLORS.input, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: 12, paddingVertical: 10, fontFamily: 'Inter-Regular', fontSize: 14, color: COLORS.text,
  },
  notesInput: { minHeight: 64, textAlignVertical: 'top', paddingTop: 10 },
  rowTwo: { flexDirection: 'row', gap: 10 },
  rowTwoItem: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  switchLabel: { fontFamily: 'Inter-Medium', fontSize: 14, color: COLORS.text },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white,
    paddingHorizontal: 12, paddingVertical: 7,
  },
  chipSelected: { backgroundColor: COLORS.blue, borderColor: COLORS.blue },
  chipAmber: { backgroundColor: '#f59e0b', borderColor: '#f59e0b' },
  chipText: { fontFamily: 'Inter-Medium', fontSize: 12, color: COLORS.muted },
  chipTextSelected: { color: '#ffffff' },
  colorDot: { width: 28, height: 28, borderRadius: 14 },
  colorDotSelected: { borderWidth: 3, borderColor: COLORS.text },
  recipeRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    backgroundColor: COLORS.panel, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, marginTop: 6,
  },
  recipeRowSelected: { borderColor: COLORS.blue, backgroundColor: COLORS.blueSoft },
  recipeName: { flex: 1, fontFamily: 'Inter-Medium', fontSize: 13, color: COLORS.text },
  recipeMeta: { fontFamily: 'Inter-Regular', fontSize: 11, color: COLORS.muted },
  saveError: { fontFamily: 'Inter-Regular', fontSize: 12, color: COLORS.red, marginTop: 10 },
  sheetButtons: { flexDirection: 'row', gap: 10, marginTop: 16, marginBottom: 6 },
  sheetButton: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  sheetButtonDelete: { backgroundColor: COLORS.errorSoft, borderWidth: 1, borderColor: '#f3c6c8' },
  sheetButtonDeleteText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: COLORS.red },
  sheetButtonSave: { backgroundColor: COLORS.accent },
  sheetButtonSaveText: { fontFamily: 'Inter-SemiBold', fontSize: 14, color: '#ffffff' },
});
