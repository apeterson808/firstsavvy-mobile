import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Activity,
  Check,
  CheckCircle,
  Clock,
  Gift,
  Lock,
  MapPin,
  Plane,
  Shield,
  ShoppingBag,
  Sparkles,
  Star,
  Trophy,
  XCircle,
} from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS } from '@/lib/theme';
import {
  cashInStars,
  claimTripStars,
  fetchActiveTripForChild,
  fetchActivity,
  fetchChildProfile,
  fetchCompletions,
  fetchRewardsForChild,
  fetchStarBalance,
  fetchTasksForChild,
  fetchUnclaimedTrips,
  redeemGoal,
  submitTaskCompletion,
  type ActivityRow,
  type ActiveTrip,
  type ChildCompletion,
  type ChildProfileRow,
  type ChildReward,
  type ChildTask,
} from '@/lib/childViewData';
import { ICON_MAP } from '@/lib/iconMap';

const PAGE_SIZE = 10;

function isTaskLocked(task: ChildTask, lastCompletion: ChildCompletion | null): boolean {
  if (!lastCompletion) return false;
  if (lastCompletion.status === 'rejected') return false;
  const { frequency } = task;
  const lastTime = new Date(lastCompletion.submitted_at ?? Date.now());
  const now = new Date();

  if (frequency === 'daily') {
    const nextReset = new Date(lastTime);
    nextReset.setDate(nextReset.getDate() + 1);
    nextReset.setHours(0, 0, 0, 0);
    return now < nextReset;
  }
  if (frequency === 'weekly') {
    const nextReset = new Date(lastTime);
    nextReset.setDate(nextReset.getDate() + 7);
    return now < nextReset;
  }
  if (frequency === 'one_time') {
    return lastCompletion.status === 'pending' || lastCompletion.status === 'approved';
  }
  return false;
}

function formatShort(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    + ' at '
    + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    + ' · '
    + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${Math.floor(diffHours / 24)}d ago`;
}

function initials(name: string | null): string {
  if (!name) return 'C';
  return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
}

function TaskGlyph({ name, color, size = 22 }: { name: string | null; color: string; size?: number }) {
  const Icon = name ? (ICON_MAP[name] ?? Star) : Star;
  return <Icon size={size} color={COLORS.white} strokeWidth={2} />;
}

// ─── Task card (web TaskCard) ────────────────────────────────────────────────

function TaskCard({ task, lastCompletion, locked, onComplete }: {
  task: ChildTask;
  lastCompletion: ChildCompletion | null;
  locked: boolean;
  onComplete: (task: ChildTask, notes: string) => void;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const accent = task.color || '#3B82F6';
  const lastRequested = lastCompletion?.submitted_at ?? null;
  const isPending = locked && lastCompletion?.status === 'pending';

  return (
    <>
      <Pressable
        onPress={() => { if (!locked) { setNotes(''); setDialogOpen(true); } }}
        style={({ pressed }) => [
          styles.taskCard,
          { borderColor: locked ? '#CBD5E1' : accent, opacity: locked ? 0.6 : pressed ? 0.96 : 1 },
        ]}
      >
        <View style={[styles.taskIconBox, { backgroundColor: accent }]}>
          <TaskGlyph name={task.icon} color={accent} />
        </View>
        <View style={styles.taskBody}>
          <Text style={styles.taskTitle}>{task.title}</Text>
          {task.description ? <Text style={styles.taskDesc}>{task.description}</Text> : null}
          {lastRequested ? (
            <View style={styles.taskLastRow}>
              <Clock size={11} color="#94a3b8" />
              <Text style={styles.taskLastText}>Last requested: {formatShort(lastRequested)}</Text>
            </View>
          ) : null}
        </View>
        {locked ? (
          <View style={styles.taskLockWrap}>
            <Lock size={15} color={isPending ? '#d97706' : '#94a3b8'} />
            <Text style={[styles.taskLockText, isPending && { color: '#d97706' }]}>
              {isPending ? 'Pending' : 'Done'}
            </Text>
          </View>
        ) : (
          <View style={styles.taskStarsWrap}>
            <Star size={17} color="#eab308" fill="#eab308" />
            <Text style={styles.taskStarsText}>{task.star_reward || 1}</Text>
          </View>
        )}
      </Pressable>

      <Modal transparent visible={dialogOpen} animationType="fade" onRequestClose={() => setDialogOpen(false)}>
        <View style={styles.sheetOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setDialogOpen(false)} />
          <View style={styles.sheetPanel}>
            <LinearGradient colors={[accent, accent]} style={styles.sheetHeader}>
              <View style={styles.sheetHeaderIcon}>
                <TaskGlyph name={task.icon} color={accent} size={18} />
              </View>
              <View style={styles.sheetHeaderText}>
                <Text style={styles.sheetHeaderKicker}>Complete Task</Text>
                <Text style={styles.sheetHeaderTitle}>{task.title}</Text>
              </View>
              <View style={styles.sheetHeaderStars}>
                <Star size={14} color="#fde047" fill="#fde047" />
                <Text style={styles.sheetHeaderStarsText}>{task.star_reward || 1}</Text>
              </View>
            </LinearGradient>
            <View style={styles.sheetBody}>
              <TextInput
                style={styles.notesInput}
                placeholder="Any notes for your parent? (optional)"
                placeholderTextColor="#94a3b8"
                value={notes}
                onChangeText={setNotes}
                multiline
                numberOfLines={3}
              />
              <View style={styles.sheetBtnRow}>
                <Pressable style={styles.sheetBtnOutline} onPress={() => setDialogOpen(false)}>
                  <Text style={styles.sheetBtnOutlineText}>Cancel</Text>
                </Pressable>
                <Pressable style={[styles.sheetBtnPrimary, { backgroundColor: accent }]} onPress={() => { onComplete(task, notes); setDialogOpen(false); }}>
                  <Sparkles size={15} color={COLORS.white} />
                  <Text style={styles.sheetBtnPrimaryText}>Submit for Approval</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

// ─── Goal card (web RewardCard) ──────────────────────────────────────────────

function RewardCard({ reward, starBalance, onRedeem }: {
  reward: ChildReward;
  starBalance: number;
  onRedeem: (reward: ChildReward) => void;
}) {
  const isRedeemed = reward.status === 'redeemed';
  const cost = reward.star_cost ?? 0;
  const canAfford = starBalance >= cost;
  const progress = cost > 0 ? Math.min((starBalance / cost) * 100, 100) : 100;
  const starsNeeded = Math.max(cost - starBalance, 0);
  const accent = reward.color || '#f59e0b';

  return (
    <View
      style={[
        styles.rewardCard,
        isRedeemed
          ? { borderColor: '#bbf7d0', backgroundColor: 'rgba(240,253,244,0.6)' }
          : canAfford
            ? { borderColor: '#fbbf24' }
            : { borderColor: '#e2e8f0', opacity: 0.72 },
      ]}
    >
      <View style={styles.rewardTop}>
        {reward.image_url ? (
          <Image source={{ uri: reward.image_url }} style={styles.rewardImage} />
        ) : (
          <View style={[styles.rewardIconBox, { backgroundColor: accent }]}>
            {(() => { const Icon = reward.icon ? (ICON_MAP[reward.icon] ?? Gift) : Gift; return <Icon size={20} color={COLORS.white} strokeWidth={2} />; })()}
          </View>
        )}
        <View style={styles.rewardBody}>
          <View style={styles.rewardTitleRow}>
            <Text style={styles.rewardTitle}>{reward.title}</Text>
            <View style={styles.rewardCostWrap}>
              <Star size={15} color="#f59e0b" fill="#f59e0b" />
              <Text style={styles.rewardCostText}>{cost}</Text>
            </View>
          </View>
          {reward.description ? <Text style={styles.rewardDesc}>{reward.description}</Text> : null}
          {isRedeemed ? (
            <View style={styles.claimedChip}>
              <Check size={11} color="#15803d" />
              <Text style={styles.claimedChipText}>
                Claimed{reward.redeemed_at ? ` ${new Date(reward.redeemed_at).toLocaleDateString()}` : ''}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {!isRedeemed ? (
        <>
          <View style={styles.progressWrap}>
            <View style={styles.progressLabels}>
              <Text style={styles.progressHint}>
                {canAfford ? 'You can get this!' : `${starsNeeded} more star${starsNeeded === 1 ? '' : 's'} needed`}
              </Text>
              <Text style={styles.progressCount}>{starBalance} / {cost}</Text>
            </View>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress}%` }]} />
            </View>
          </View>
          <Pressable
            disabled={!canAfford}
            onPress={() => { if (canAfford) onRedeem(reward); }}
            style={[styles.claimBtn, canAfford ? styles.claimBtnReady : styles.claimBtnLocked]}
          >
            {canAfford ? (
              <>
                <Sparkles size={14} color={COLORS.white} />
                <Text style={styles.claimBtnText}>Claim Now</Text>
              </>
            ) : (
              <>
                <Lock size={14} color="#94a3b8" />
                <Text style={styles.claimBtnLockedText}>Locked</Text>
              </>
            )}
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

// ─── Activity tab (web ActivityTab, read-only in child view) ─────────────────

const TYPE_CONFIG: Record<ActivityRow['type'], { badgeBg: string; badgeText: string; rowBg: string; Icon: typeof Clock; iconColor: string }> = {
  pending: { badgeBg: '#fef3c7', badgeText: '#92400e', rowBg: 'rgba(255,251,235,0.6)', Icon: Clock, iconColor: '#d97706' },
  pending_cash_in: { badgeBg: '#fef3c7', badgeText: '#92400e', rowBg: 'rgba(255,251,235,0.6)', Icon: ShoppingBag, iconColor: '#f43f5e' },
  task_approved: { badgeBg: '#dcfce7', badgeText: '#166534', rowBg: 'transparent', Icon: CheckCircle, iconColor: '#16a34a' },
  task_rejected: { badgeBg: '#fee2e2', badgeText: '#991b1b', rowBg: 'transparent', Icon: XCircle, iconColor: '#ef4444' },
  stars_awarded: { badgeBg: '#fef9c3', badgeText: '#854d0e', rowBg: 'transparent', Icon: Star, iconColor: '#eab308' },
  reward_redeemed: { badgeBg: '#dbeafe', badgeText: '#1e40af', rowBg: 'transparent', Icon: Gift, iconColor: '#3b82f6' },
  spend_stars: { badgeBg: '#ffe4e6', badgeText: '#9f1239', rowBg: 'transparent', Icon: ShoppingBag, iconColor: '#f43f5e' },
  trip_stars_banked: { badgeBg: '#e0f2fe', badgeText: '#075985', rowBg: 'transparent', Icon: Plane, iconColor: '#0ea5e9' },
};

function rowLabel(row: ActivityRow): string {
  if (row.type === 'pending') return 'Needs Review';
  if (row.type === 'pending_cash_in') return 'Needs Approval';
  if (row.type === 'task_approved') return row.reviewerName ? `Approved by ${row.reviewerName}` : 'Task Approved';
  if (row.type === 'task_rejected') return row.reviewerName ? `Rejected by ${row.reviewerName}` : 'Task Rejected';
  if (row.type === 'stars_awarded') return 'Stars Awarded';
  if (row.type === 'reward_redeemed') return 'Goal Claimed';
  if (row.type === 'spend_stars') return 'Spent at Store';
  if (row.type === 'trip_stars_banked') return 'Claimed Trip Stars';
  return '';
}

function ActivityFeed({ childProfileId, currentBalance }: { childProfileId: string; currentBalance: number }) {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [visible, setVisible] = useState(PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchActivity(childProfileId, currentBalance)
      .then((data) => { if (!cancelled) setRows(data); })
      .catch(() => { if (!cancelled) setRows([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [childProfileId, currentBalance]);

  if (loading) {
    return <Text style={styles.activityLoading}>Loading activity...</Text>;
  }
  if (rows.length === 0) {
    return (
      <View style={styles.emptyCard}>
        <Text style={styles.emptyText}>No activity yet</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      {rows.slice(0, visible).map((row) => {
        const cfg = TYPE_CONFIG[row.type];
        const isPending = row.type === 'pending' || row.type === 'pending_cash_in';
        return (
          <View key={row.id} style={[styles.activityRow, { backgroundColor: cfg.rowBg }]}>
            <View style={[styles.activityIcon, { backgroundColor: row.taskColor || '#F59E0B' }]}>
              {isPending ? (
                (() => { const Icon = row.taskIcon ? (ICON_MAP[row.taskIcon] ?? Clock) : Clock; return <Icon size={14} color={COLORS.white} strokeWidth={2} />; })()
              ) : (
                <cfg.Icon size={15} color={cfg.iconColor} />
              )}
            </View>
            <View style={styles.activityBody}>
              <View style={styles.activityTitleRow}>
                <Text style={styles.activityTitle}>{row.title}</Text>
                {row.starsDelta !== 0 ? (
                  <Text style={[styles.activityDelta, { color: row.starsDelta > 0 ? '#16a34a' : '#ef4444' }]}>
                    {row.starsDelta > 0 ? '+' : ''}{row.starsDelta}★
                  </Text>
                ) : null}
              </View>
              <View style={styles.activityMetaRow}>
                <Text style={styles.activityTime}>{formatDateTime(row.time)}</Text>
                {isPending ? <Text style={styles.activityPendingAgo}>{formatTimeAgo(row.time)}</Text> : null}
                <View style={[styles.activityBadge, { backgroundColor: cfg.badgeBg }]}>
                  <Text style={[styles.activityBadgeText, { color: cfg.badgeText }]}>{rowLabel(row)}</Text>
                </View>
                {!isPending ? (
                  <View style={styles.activityBalance}>
                    <Star size={11} color="#facc15" fill="#facc15" />
                    <Text style={styles.activityBalanceText}>{row.balanceAfter}</Text>
                  </View>
                ) : null}
              </View>
              {row.note ? <Text style={styles.activityNote}>"{row.note}"</Text> : null}
            </View>
          </View>
        );
      })}
      {rows.length > visible ? (
        <Pressable style={styles.loadMoreBtn} onPress={() => setVisible((c) => c + PAGE_SIZE)}>
          <Text style={styles.loadMoreText}>Load more</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ─── Cash-in sheet (web CashInStarsDialog) ───────────────────────────────────

function CashInSheet({ open, onClose, childProfileId, starBalance, onSuccess }: {
  open: boolean;
  onClose: () => void;
  childProfileId: string;
  starBalance: number;
  onSuccess: () => void;
}) {
  const [stars, setStars] = useState(1);
  const [itemName, setItemName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) { setStars(1); setItemName(''); setStoreName(''); setError(null); }
  }, [open]);

  const clamped = Math.min(Math.max(stars, 1), Math.max(starBalance, 1));
  const canSubmit = itemName.trim().length > 0 && clamped <= starBalance && starBalance > 0;

  async function handleCashIn() {
    if (!canSubmit || saving) return;
    setSaving(true);
    setError(null);
    try {
      await cashInStars(childProfileId, { stars: clamped, itemName: itemName.trim(), storeName: storeName.trim() || null });
      onClose();
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cash in stars');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={onClose}>
      <View style={styles.sheetOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheetPanel}>
          <View style={styles.cashInHeader}>
            <ShoppingBag size={20} color="#f43f5e" />
            <View style={styles.cashInHeaderText}>
              <Text style={styles.sheetTitle}>Cash In Stars</Text>
              <Text style={styles.sheetSubtitle}>Use stars for something being purchased right now.</Text>
            </View>
          </View>

          <View style={styles.cashInBalanceBox}>
            <View style={styles.cashInBalanceRow}>
              <Text style={styles.cashInBalanceLabel}>Regular stars</Text>
              <View style={styles.cashInBalanceValue}>
                <Star size={13} color="#fbbf24" fill="#fbbf24" />
                <Text style={styles.cashInBalanceNum}>{starBalance}</Text>
              </View>
            </View>
          </View>

          <Text style={styles.fieldLabel}>What are you getting? *</Text>
          <TextInput style={styles.fieldInput} placeholder="e.g. LEGO set" placeholderTextColor="#94a3b8" value={itemName} onChangeText={setItemName} />

          <Text style={styles.fieldLabel}>Where? (optional)</Text>
          <TextInput style={styles.fieldInput} placeholder="e.g. Target, movie theater" placeholderTextColor="#94a3b8" value={storeName} onChangeText={setStoreName} />

          <Text style={styles.fieldLabel}>Stars to cash in</Text>
          <View style={styles.stepperRow}>
            <Pressable style={styles.stepperBtn} onPress={() => setStars(Math.max(1, clamped - 1))} disabled={clamped <= 1}>
              <Text style={styles.stepperBtnText}>−</Text>
            </Pressable>
            <View style={styles.stepperValue}>
              <Star size={17} color="#facc15" fill="#facc15" />
              <Text style={styles.stepperValueText}>{clamped}</Text>
            </View>
            <Pressable style={styles.stepperBtn} onPress={() => setStars(Math.min(starBalance, clamped + 1))} disabled={clamped >= starBalance}>
              <Text style={styles.stepperBtnText}>+</Text>
            </Pressable>
          </View>
          <View style={styles.remainingBox}>
            <Text style={styles.remainingText}>Regular stars remaining: {starBalance - clamped}</Text>
          </View>

          {starBalance <= 0 ? (
            <Text style={styles.cashInError}>Not enough stars — you have {starBalance} total</Text>
          ) : null}
          {error ? <Text style={styles.cashInError}>{error}</Text> : null}

          <View style={styles.sheetBtnRow}>
            <Pressable style={styles.sheetBtnOutline} onPress={onClose}>
              <Text style={styles.sheetBtnOutlineText}>Cancel</Text>
            </Pressable>
            <Pressable style={[styles.sheetBtnPrimary, styles.cashInBtn, (!canSubmit || saving) && { opacity: 0.5 }]} onPress={handleCashIn}>
              <ShoppingBag size={15} color={COLORS.white} />
              <Text style={styles.sheetBtnPrimaryText}>
                Request {clamped} Star{clamped === 1 ? '' : 's'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ─── Trip stars celebration (web TripStarsCelebration, simplified confetti) ──

function TripStarsCelebration({ unclaimedTrips, childProfileId, onClaimed }: {
  unclaimedTrips: { trip: ActiveTrip; totalStars: number }[];
  childProfileId: string;
  onClaimed: (claimedStars: number) => void;
}) {
  const [claiming, setClaiming] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);

  if (unclaimedTrips.length === 0) return null;
  const current = unclaimedTrips[currentIdx];
  if (!current) return null;
  const accent = current.trip.color || '#f59e0b';

  async function handleClaim() {
    if (claiming) return;
    setClaiming(true);
    try {
      await claimTripStars(current.trip.id, childProfileId);
      const isLast = currentIdx + 1 >= unclaimedTrips.length;
      if (isLast) {
        onClaimed(current.totalStars);
      } else {
        setCurrentIdx((i) => i + 1);
        setClaiming(false);
      }
    } catch {
      setClaiming(false);
    }
  }

  return (
    <View style={styles.celebrationOverlay}>
      <View style={styles.celebrationCard}>
        <View style={[styles.celebrationBand, { backgroundColor: accent }]} />
        <View style={styles.celebrationBody}>
          <View style={[styles.celebrationIcon, { backgroundColor: accent }]}>
            <Plane size={34} color={COLORS.white} />
          </View>
          <Text style={styles.celebrationTitle}>Congratulations!</Text>
          <Text style={styles.celebrationSub}>You earned stars on</Text>
          <Text style={[styles.celebrationTrip, { color: accent }]}>
            {current.trip.name}{current.trip.destination ? ` · ${current.trip.destination}` : ''}
          </Text>
          <View style={styles.celebrationStarsRow}>
            <Star size={38} color="#fbbf24" fill="#fbbf24" />
            <Text style={styles.celebrationStars}>{current.totalStars}</Text>
            <Star size={38} color="#fbbf24" fill="#fbbf24" />
          </View>
          <Text style={styles.celebrationHint}>
            {current.totalStars} trip star{current.totalStars === 1 ? '' : 's'} ready to claim
          </Text>
          <Pressable style={[styles.celebrationBtn, { backgroundColor: accent }]} onPress={handleClaim} disabled={claiming}>
            <Star size={17} color={COLORS.white} fill={COLORS.white} />
            <Text style={styles.celebrationBtnText}>
              {claiming ? 'Claiming...' : `Claim ${current.totalStars} Star${current.totalStars === 1 ? '' : 's'}!`}
            </Text>
          </Pressable>
          {unclaimedTrips.length > 1 ? (
            <Text style={styles.celebrationPage}>{currentIdx + 1} of {unclaimedTrips.length} trips</Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

// ─── The kid screen (port of web BeginnerProfileView) ────────────────────────

const TABS: { key: 'tasks' | 'rewards' | 'activity'; label: string; Icon: typeof Trophy }[] = [
  { key: 'tasks', label: 'Tasks', Icon: Trophy },
  { key: 'rewards', label: 'Goals', Icon: Gift },
  { key: 'activity', label: 'Activity', Icon: Activity },
];

export function ChildKidScreen({ childProfileId, onExit }: { childProfileId: string; onExit: () => void }) {
  const [child, setChild] = useState<ChildProfileRow | null>(null);
  const [starBalance, setStarBalance] = useState(0);
  const [starsPending, setStarsPending] = useState(0);
  const [tasks, setTasks] = useState<ChildTask[]>([]);
  const [rewards, setRewards] = useState<ChildReward[]>([]);
  const [completions, setCompletions] = useState<ChildCompletion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'tasks' | 'rewards' | 'activity'>('tasks');
  const [activeTrip, setActiveTrip] = useState<ActiveTrip | null>(null);
  const [tripStars, setTripStars] = useState(0);
  const [unclaimedTrips, setUnclaimedTrips] = useState<{ trip: ActiveTrip; totalStars: number }[]>([]);
  const [celebrationStars, setCelebrationStars] = useState(0);
  const [cashInOpen, setCashInOpen] = useState(false);
  const [claimingReward, setClaimingReward] = useState<ChildReward | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const claimedTripIds = useRef<Set<string>>(new Set());

  const displayName = child ? (child.display_name ?? child.first_name ?? child.child_name) : '';
  const pendingCount = completions.filter((c) => c.status === 'pending').length;

  const showMsg = useCallback((msg: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastMsg(msg);
    toastTimer.current = setTimeout(() => setToastMsg(null), 3400);
  }, []);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);

      const [balanceResult, tasksResult, rewardsResult, completionsResult, tripResult, unclaimedResult] = await Promise.allSettled([
        fetchStarBalance(childProfileId),
        fetchTasksForChild(childProfileId),
        fetchRewardsForChild(childProfileId),
        fetchCompletions(childProfileId),
        fetchActiveTripForChild(childProfileId),
        fetchUnclaimedTrips(childProfileId),
      ]);

      if (balanceResult.status === 'fulfilled') setStarBalance(balanceResult.value.stars_balance);
      if (tasksResult.status === 'fulfilled') setTasks(tasksResult.value ?? []);
      if (rewardsResult.status === 'fulfilled') setRewards(rewardsResult.value ?? []);
      const completionsValue = completionsResult.status === 'fulfilled' ? (completionsResult.value ?? []) : [];
      setCompletions(completionsValue);
      setStarsPending(completionsValue.filter((c) => c.status === 'pending').reduce((sum, c) => sum + (c.stars_earned ?? 0), 0));
      if (tripResult.status === 'fulfilled') {
        setActiveTrip(tripResult.value.trip);
        setTripStars(tripResult.value.tripStars);
      }
      if (unclaimedResult.status === 'fulfilled') {
        setUnclaimedTrips(unclaimedResult.value.filter((t) => !claimedTripIds.current.has(t.trip.id)));
      }
    } catch {
      setLoadError('Something went wrong. Pull down to try again.');
    } finally {
      setLoading(false);
    }
  }, [childProfileId]);

  useEffect(() => {
    fetchChildProfile(childProfileId)
      .then(setChild)
      .catch(() => setChild(null));
  }, [childProfileId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleTaskComplete(task: ChildTask, notes: string) {
    try {
      await submitTaskCompletion(task.id, childProfileId, notes.trim() || null);
      showMsg('Task submitted! Waiting for approval');
      await loadData();
    } catch {
      setActionError('Failed to submit task');
    }
  }

  async function handleRedeem(reward: ChildReward) {
    try {
      const result = await redeemGoal(reward.id, childProfileId);
      setClaimingReward(null);
      showMsg(`Claimed: ${result.reward_title}! Spent ${result.stars_spent} stars`);
      await loadData();
    } catch (err) {
      setClaimingReward(null);
      showMsg(err instanceof Error ? err.message : 'Failed to claim goal');
    }
  }

  function handleClaimed(claimedStars: number) {
    setUnclaimedTrips([]);
    setCelebrationStars(claimedStars);
    setTimeout(() => setCelebrationStars(0), 2600);
    loadData();
  }

  const tasksWithLastCompletion = useMemo(() => tasks
    .map((task) => {
      const taskComps = completions.filter((c) => c.task_id === task.id);
      const lastCompletion = taskComps[0] ?? null;
      return { task, lastCompletion, locked: isTaskLocked(task, lastCompletion) };
    })
    .sort((a, b) => (a.locked === b.locked ? 0 : a.locked ? 1 : -1)), [tasks, completions]);

  const availableRewards = rewards.filter((r) => r.status === 'available' || r.status === null);
  const redeemedRewards = rewards.filter((r) => r.status === 'redeemed');

  if (loading && !child) {
    return (
      <View style={styles.loadingWrap}>
        <Sparkles size={44} color="#f59e0b" />
        <ActivityIndicator size="small" color="#f59e0b" style={{ marginTop: 14 }} />
        <Text style={styles.loadingText}>Loading your adventure...</Text>
      </View>
    );
  }

  return (
    <View style={styles.screenRoot}>
      <LinearGradient colors={['#f0f9ff', '#eff6ff', '#ecfeff']} style={StyleSheet.absoluteFill} />
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.headerBar}>
          <Pressable onPress={onExit} style={styles.headerExit} hitSlop={8}>
            <Text style={styles.headerExitText}>Exit Child View</Text>
          </Pressable>
          <Text style={styles.headerLogo}>FIRST{'\n'}SAVVY</Text>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Greeting + star pill */}
          <View style={styles.greetingRow}>
            <View style={styles.avatarCircle}>
              {child?.avatar_url ? (
                <Image source={{ uri: child.avatar_url }} style={styles.avatarImage} />
              ) : (
                <Text style={styles.avatarInitials}>{initials(displayName)}</Text>
              )}
            </View>
            <View style={styles.greetingText}>
              <Text style={styles.greetingTitle}>Hi, {displayName}!</Text>
              <Text style={styles.greetingSub}>Ready to earn some stars?</Text>
            </View>
            <Pressable style={styles.starPill} onPress={() => setCashInOpen(true)}>
              <Star size={22} color={COLORS.white} fill={COLORS.white} />
              <Text style={styles.starPillText}>{starBalance}</Text>
              <View style={styles.starPillPip}>
                <Gift size={12} color={COLORS.white} />
              </View>
            </Pressable>
          </View>

          {starsPending > 0 ? (
            <View style={styles.pendingCard}>
              <Clock size={14} color="#d97706" />
              <Text style={styles.pendingText}>
                {starsPending} star{starsPending === 1 ? '' : 's'} waiting for approval
              </Text>
            </View>
          ) : null}

          {/* Active trip banner */}
          {activeTrip ? (
            <View style={[styles.tripBanner, { borderColor: activeTrip.color || '#f59e0b' }]}>
              <View style={[styles.tripIcon, { backgroundColor: activeTrip.color || '#f59e0b' }]}>
                <Plane size={19} color={COLORS.white} />
              </View>
              <View style={styles.tripBody}>
                <Text style={[styles.tripName, { color: activeTrip.color || '#d97706' }]}>{activeTrip.name}</Text>
                {activeTrip.destination ? (
                  <View style={styles.tripMetaRow}>
                    <MapPin size={11} color="#64748b" />
                    <Text style={styles.tripMetaText}>{activeTrip.destination}</Text>
                  </View>
                ) : null}
                <View style={styles.tripMetaRow}>
                  <Text style={styles.tripMetaText}>
                    {formatShort(activeTrip.start_date)} – {formatShort(activeTrip.end_date).split(' at ')[0]}
                  </Text>
                </View>
              </View>
              <View style={styles.tripStarsChip}>
                <Star size={17} color="#fbbf24" fill="#fbbf24" />
                <Text style={styles.tripStarsText}>{tripStars}</Text>
              </View>
            </View>
          ) : null}

          {/* Tabs */}
          <View style={styles.tabBar}>
            {TABS.map(({ key, label, Icon }) => {
              const isActive = activeTab === key;
              const showBadge = key === 'activity' && pendingCount > 0;
              return (
                <Pressable key={key} style={[styles.tabBtn, isActive && styles.tabBtnActive]} onPress={() => setActiveTab(key)}>
                  <Icon size={15} color={isActive ? COLORS.white : '#64748b'} strokeWidth={2} />
                  <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>{label}</Text>
                  {showBadge ? (
                    <View style={styles.tabBadge}>
                      <Text style={styles.tabBadgeText}>{pendingCount > 9 ? '9+' : pendingCount}</Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {/* Tasks tab */}
          {activeTab === 'tasks' ? (
            tasksWithLastCompletion.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No tasks right now. Check back soon!</Text>
              </View>
            ) : (
              tasksWithLastCompletion.map(({ task, lastCompletion, locked }) => (
                <TaskCard key={task.id} task={task} lastCompletion={lastCompletion} locked={locked} onComplete={handleTaskComplete} />
              ))
            )
          ) : null}

          {/* Goals tab */}
          {activeTab === 'rewards' ? (
            availableRewards.length === 0 && redeemedRewards.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>No goals yet. Ask your parent to add some!</Text>
              </View>
            ) : (
              <>
                {availableRewards.map((reward) => (
                  <RewardCard key={reward.id} reward={reward} starBalance={starBalance} onRedeem={(r) => setClaimingReward(r)} />
                ))}
                {redeemedRewards.length > 0 ? (
                  <>
                    <Text style={styles.redeemedHeading}>Redeemed</Text>
                    {redeemedRewards.map((reward) => (
                      <RewardCard key={reward.id} reward={reward} starBalance={starBalance} onRedeem={(r) => setClaimingReward(r)} />
                    ))}
                  </>
                ) : null}
              </>
            )
          ) : null}

          {/* Activity tab */}
          {activeTab === 'activity' ? (
            <ActivityFeed childProfileId={childProfileId} currentBalance={starBalance} />
          ) : null}

          {/* Privacy button */}
          <Pressable style={styles.privacyBtn} onPress={() => setPrivacyOpen(true)}>
            <Shield size={12} color="#0f766e" />
            <Text style={styles.privacyBtnText}>My Privacy</Text>
          </Pressable>
        </ScrollView>

        {/* Claim-goal confirm */}
        <Modal transparent visible={claimingReward !== null} animationType="fade" onRequestClose={() => setClaimingReward(null)}>
          <View style={styles.sheetOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setClaimingReward(null)} />
            {claimingReward ? (
              <View style={styles.confirmPanel}>
                <View style={styles.confirmTitleRow}>
                  <Sparkles size={19} color="#f59e0b" />
                  <Text style={styles.confirmTitle}>Claim Goal?</Text>
                </View>
                <Text style={styles.confirmBody}>
                  Are you sure you want to claim{' '}
                  <Text style={styles.confirmBold}>{claimingReward.title}</Text> for{' '}
                  <Text style={styles.confirmStars}>{claimingReward.star_cost ?? 0} stars</Text>?
                </Text>
                <View style={styles.confirmBalanceBox}>
                  <Text style={styles.confirmBalanceLine}>You currently have: <Text style={styles.confirmBold}>{starBalance} stars</Text></Text>
                  <Text style={styles.confirmBalanceLine}>After redemption: <Text style={styles.confirmBold}>{starBalance - (claimingReward.star_cost ?? 0)} stars</Text></Text>
                </View>
                <View style={styles.sheetBtnRow}>
                  <Pressable style={styles.sheetBtnOutline} onPress={() => setClaimingReward(null)}>
                    <Text style={styles.sheetBtnOutlineText}>Cancel</Text>
                  </Pressable>
                  <Pressable style={[styles.sheetBtnPrimary, styles.claimConfirmBtn]} onPress={() => handleRedeem(claimingReward)}>
                    <Gift size={15} color={COLORS.white} />
                    <Text style={styles.sheetBtnPrimaryText}>Claim Now</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        </Modal>

        {/* Privacy notice */}
        <Modal transparent visible={privacyOpen} animationType="fade" onRequestClose={() => setPrivacyOpen(false)}>
          <View style={styles.sheetOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setPrivacyOpen(false)} />
            <View style={styles.privacyPanel}>
              <View style={styles.privacyIcon}>
                <Shield size={24} color="#0d9488" />
              </View>
              <Text style={styles.privacyTitle}>Your Privacy</Text>
              <Text style={styles.privacyBody}>
                Your parent or guardian manages your information in First Savvy. They can see and change what's
                stored about you. If you have any questions, just ask them!
              </Text>
              <Pressable style={styles.sheetBtnOutline} onPress={() => setPrivacyOpen(false)}>
                <Text style={styles.sheetBtnOutlineText}>Close</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Trip stars celebration */}
        {unclaimedTrips.length > 0 ? (
          <TripStarsCelebration unclaimedTrips={unclaimedTrips} childProfileId={childProfileId} onClaimed={handleClaimed} />
        ) : null}

        {/* Cash-in sheet */}
        <CashInSheet open={cashInOpen} onClose={() => setCashInOpen(false)} childProfileId={childProfileId} starBalance={starBalance} onSuccess={loadData} />

        {/* Toast */}
        {toastMsg ? (
          <View style={styles.toastWrap} pointerEvents="none">
            <View style={styles.toast}>
              <Text style={styles.toastText}>{toastMsg}</Text>
            </View>
          </View>
        ) : null}
        {actionError ? (
          <View style={styles.toastWrap} pointerEvents="none">
            <View style={[styles.toast, styles.toastError]}>
              <Text style={styles.toastText}>{actionError}</Text>
            </View>
          </View>
        ) : null}

        {/* Star celebration */}
        {celebrationStars > 0 ? (
          <View style={styles.celebrationFloating} pointerEvents="none">
            <Star size={40} color="#eab308" fill="#eab308" />
            <Text style={styles.celebrationFloatingText}>+{celebrationStars}</Text>
          </View>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: { flex: 1 },
  safeArea: { flex: 1 },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f0f9ff' },
  loadingText: { fontFamily: 'Inter-Medium', fontSize: 16, color: '#475569', marginTop: 10 },
  headerBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 10, backgroundColor: COLORS.white,
    borderBottomWidth: 1, borderBottomColor: '#e2e8f0',
  },
  headerExit: {
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999,
    backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe',
  },
  headerExitText: { fontFamily: 'Inter-SemiBold', fontSize: 12, color: '#2563eb' },
  headerLogo: { fontFamily: 'Inter-Black', fontSize: 15, letterSpacing: 2, color: '#0f172a', textAlign: 'right', lineHeight: 18 },
  scroll: { flex: 1 },
  content: { padding: 14, gap: 14, paddingBottom: 40 },
  greetingRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarCircle: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: '#38bdf8',
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  avatarImage: { width: 56, height: 56 },
  avatarInitials: { fontFamily: 'Inter-Bold', fontSize: 20, color: COLORS.white },
  greetingText: { flex: 1, minWidth: 0 },
  greetingTitle: { fontFamily: 'Inter-Bold', fontSize: 22, color: '#0f172a' },
  greetingSub: { fontFamily: 'Inter-Regular', fontSize: 13, color: '#475569', marginTop: 2 },
  starPill: {
    flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#f59e0b',
    borderRadius: 18, borderWidth: 2, borderColor: '#d97706', paddingHorizontal: 13,
    paddingVertical: 13, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 }, elevation: 5,
  },
  starPillText: { fontFamily: 'Inter-Black', fontSize: 22, color: COLORS.white },
  starPillPip: {
    position: 'absolute', bottom: -7, right: -7, width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#f43f5e', alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: COLORS.white,
  },
  pendingCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fffbeb',
    borderColor: '#fde68a', borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9,
  },
  pendingText: { fontFamily: 'Inter-SemiBold', fontSize: 12.5, color: '#92400e' },
  tripBanner: {
    flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#fffbeb',
    borderWidth: 2, borderRadius: 14, padding: 12,
  },
  tripIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tripBody: { flex: 1, minWidth: 0, gap: 2 },
  tripName: { fontFamily: 'Inter-Bold', fontSize: 14.5 },
  tripMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tripMetaText: { fontFamily: 'Inter-Regular', fontSize: 11, color: '#64748b' },
  tripStarsChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.white,
    borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7, borderWidth: 1, borderColor: '#e2e8f0',
  },
  tripStarsText: { fontFamily: 'Inter-Black', fontSize: 17, color: '#d97706' },
  tabBar: {
    flexDirection: 'row', gap: 4, backgroundColor: COLORS.white, borderRadius: 13,
    padding: 4, borderWidth: 1, borderColor: '#e2e8f0',
  },
  tabBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    paddingVertical: 9, borderRadius: 10,
  },
  tabBtnActive: { backgroundColor: '#3b82f6' },
  tabLabel: { fontFamily: 'Inter-SemiBold', fontSize: 13, color: '#64748b' },
  tabLabelActive: { color: COLORS.white },
  tabBadge: {
    position: 'absolute', top: -5, right: 2, minWidth: 17, height: 17, borderRadius: 9,
    backgroundColor: '#f59e0b', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3,
  },
  tabBadgeText: { fontFamily: 'Inter-Bold', fontSize: 10, color: COLORS.white },
  taskCard: {
    flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: COLORS.white,
    borderWidth: 2, borderRadius: 15, padding: 13,
  },
  taskIconBox: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  taskBody: { flex: 1, minWidth: 0, gap: 2 },
  taskTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15.5, color: '#0f172a', lineHeight: 19 },
  taskDesc: { fontFamily: 'Inter-Regular', fontSize: 12, color: '#64748b' },
  taskLastRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  taskLastText: { fontFamily: 'Inter-Regular', fontSize: 10.5, color: '#94a3b8' },
  taskLockWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  taskLockText: { fontFamily: 'Inter-Medium', fontSize: 12.5, color: '#94a3b8' },
  taskStarsWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  taskStarsText: { fontFamily: 'Inter-Bold', fontSize: 16, color: '#ca8a04' },
  rewardCard: { borderWidth: 2, borderRadius: 15, backgroundColor: COLORS.white, padding: 13, gap: 11 },
  rewardTop: { flexDirection: 'row', gap: 11 },
  rewardImage: { width: 48, height: 48, borderRadius: 10 },
  rewardIconBox: { width: 44, height: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rewardBody: { flex: 1, minWidth: 0, gap: 3 },
  rewardTitleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  rewardTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15.5, color: '#0f172a', flex: 1, flexShrink: 1, lineHeight: 19 },
  rewardCostWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rewardCostText: { fontFamily: 'Inter-Bold', fontSize: 15, color: '#f59e0b' },
  rewardDesc: { fontFamily: 'Inter-Regular', fontSize: 12, color: '#64748b' },
  claimedChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    backgroundColor: '#dcfce7', borderColor: '#bbf7d0', borderWidth: 1,
    borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3,
  },
  claimedChipText: { fontFamily: 'Inter-Medium', fontSize: 11, color: '#15803d' },
  progressWrap: { gap: 6 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  progressHint: { fontFamily: 'Inter-Medium', fontSize: 11.5, color: '#475569' },
  progressCount: { fontFamily: 'Inter-Regular', fontSize: 11, color: '#94a3b8' },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: '#e2e8f0', overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3, backgroundColor: '#f59e0b' },
  claimBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    borderRadius: 11, paddingVertical: 10,
  },
  claimBtnReady: { backgroundColor: '#f59e0b' },
  claimBtnLocked: { backgroundColor: '#e2e8f0' },
  claimBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 13.5, color: COLORS.white },
  claimBtnLockedText: { fontFamily: 'Inter-SemiBold', fontSize: 13.5, color: '#94a3b8' },
  redeemedHeading: { fontFamily: 'Inter-SemiBold', fontSize: 14.5, color: '#475569', marginTop: 4 },
  card: { backgroundColor: COLORS.white, borderRadius: 15, borderWidth: 1, borderColor: '#e2e8f0', overflow: 'hidden' },
  activityLoading: { textAlign: 'center', color: '#64748b', paddingVertical: 24, fontFamily: 'Inter-Regular' },
  activityRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  activityIcon: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  activityBody: { flex: 1, minWidth: 0, gap: 4 },
  activityTitleRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  activityTitle: { fontFamily: 'Inter-Medium', fontSize: 13.5, color: '#0f172a', flex: 1, flexShrink: 1, lineHeight: 17 },
  activityDelta: { fontFamily: 'Inter-Bold', fontSize: 11.5 },
  activityMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  activityTime: { fontFamily: 'Inter-Regular', fontSize: 10.5, color: '#94a3b8' },
  activityPendingAgo: { fontFamily: 'Inter-Medium', fontSize: 10.5, color: '#d97706' },
  activityBadge: { borderRadius: 999, borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 6, paddingVertical: 1.5 },
  activityBadgeText: { fontFamily: 'Inter-Medium', fontSize: 9.5 },
  activityBalance: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 'auto' },
  activityBalanceText: { fontFamily: 'Inter-Medium', fontSize: 11, color: '#475569' },
  activityNote: { fontFamily: 'Inter-Regular', fontSize: 11, color: '#64748b', fontStyle: 'italic' },
  loadMoreBtn: { alignItems: 'center', paddingVertical: 12 },
  loadMoreText: { fontFamily: 'Inter-Medium', fontSize: 13, color: '#475569' },
  emptyCard: { backgroundColor: COLORS.white, borderRadius: 15, borderWidth: 1, borderColor: '#e2e8f0', paddingVertical: 30, alignItems: 'center' },
  emptyText: { fontFamily: 'Inter-Regular', fontSize: 13.5, color: '#64748b', textAlign: 'center', paddingHorizontal: 20 },
  sheetOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  sheetPanel: { width: '100%', maxWidth: 380, borderRadius: 18, backgroundColor: COLORS.white, overflow: 'hidden' },
  sheetHeader: { padding: 16, flexDirection: 'row', alignItems: 'center', gap: 11 },
  sheetHeaderIcon: { width: 34, height: 34, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  sheetHeaderText: { flex: 1, minWidth: 0 },
  sheetHeaderKicker: { fontFamily: 'Inter-Medium', fontSize: 10, letterSpacing: 1, color: 'rgba(255,255,255,0.8)', textTransform: 'uppercase' },
  sheetHeaderTitle: { fontFamily: 'Inter-Bold', fontSize: 16, color: COLORS.white, lineHeight: 20 },
  sheetHeaderStars: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  sheetHeaderStarsText: { fontFamily: 'Inter-Bold', fontSize: 12.5, color: '#fde047' },
  sheetBody: { padding: 16, gap: 12 },
  notesInput: {
    borderWidth: 1.5, borderColor: '#e2e8f0', borderRadius: 11, padding: 11,
    minHeight: 76, textAlignVertical: 'top', color: '#0f172a', fontSize: 13.5,
    fontFamily: 'Inter-Regular',
  },
  sheetBtnRow: { flexDirection: 'row', gap: 10 },
  sheetBtnOutline: {
    flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 11,
    borderWidth: 1.5, borderColor: '#e2e8f0', paddingVertical: 11, backgroundColor: COLORS.white,
  },
  sheetBtnOutlineText: { fontFamily: 'Inter-SemiBold', fontSize: 13.5, color: '#334155' },
  sheetBtnPrimary: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderRadius: 11, paddingVertical: 11,
  },
  sheetBtnPrimaryText: { fontFamily: 'Inter-SemiBold', fontSize: 13.5, color: COLORS.white },
  cashInHeader: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 16, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  cashInHeaderText: { flex: 1 },
  sheetTitle: { fontFamily: 'Inter-Bold', fontSize: 17, color: '#0f172a' },
  sheetSubtitle: { fontFamily: 'Inter-Regular', fontSize: 12.5, color: '#64748b', marginTop: 2 },
  cashInBalanceBox: { backgroundColor: '#fffbeb', borderColor: '#fde68a', borderWidth: 1, borderRadius: 11, padding: 11, gap: 5 },
  cashInBalanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cashInBalanceLabel: { fontFamily: 'Inter-Medium', fontSize: 13, color: '#b45309' },
  cashInBalanceValue: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cashInBalanceNum: { fontFamily: 'Inter-Bold', fontSize: 14, color: '#78350f' },
  fieldLabel: { fontFamily: 'Inter-Medium', fontSize: 13, color: '#334155' },
  fieldInput: {
    borderWidth: 1.5, borderColor: '#e2e8f0', borderRadius: 11, paddingHorizontal: 12,
    paddingVertical: 9, fontSize: 13.5, color: '#0f172a', fontFamily: 'Inter-Regular',
  },
  stepperRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepperBtn: {
    width: 38, height: 38, borderRadius: 10, borderWidth: 1.5, borderColor: '#e2e8f0',
    alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.white,
  },
  stepperBtnText: { fontFamily: 'Inter-Bold', fontSize: 19, color: '#334155' },
  stepperValue: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  stepperValueText: { fontFamily: 'Inter-Bold', fontSize: 21, color: '#0f172a' },
  remainingBox: { backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 10, padding: 10 },
  remainingText: { fontFamily: 'Inter-Medium', fontSize: 12.5, color: '#475569' },
  cashInError: { fontFamily: 'Inter-Medium', fontSize: 12, color: '#dc2626', textAlign: 'center' },
  cashInBtn: { backgroundColor: '#f43f5e' },
  claimConfirmBtn: { backgroundColor: '#f59e0b' },
  confirmPanel: { width: '100%', maxWidth: 340, borderRadius: 18, backgroundColor: COLORS.white, padding: 20, gap: 13 },
  confirmTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  confirmTitle: { fontFamily: 'Inter-Bold', fontSize: 17, color: '#0f172a' },
  confirmBody: { fontFamily: 'Inter-Regular', fontSize: 14, color: '#475569', lineHeight: 20 },
  confirmBold: { fontFamily: 'Inter-Bold', color: '#0f172a' },
  confirmStars: { fontFamily: 'Inter-Bold', color: '#d97706' },
  confirmBalanceBox: { backgroundColor: '#fffbeb', borderColor: '#fde68a', borderWidth: 1, borderRadius: 11, padding: 11, gap: 4 },
  confirmBalanceLine: { fontFamily: 'Inter-Regular', fontSize: 12.5, color: '#92400e' },
  privacyBtn: {
    alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: '#f0fdfa', borderColor: '#99f6e4', borderWidth: 1,
    borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6,
  },
  privacyBtnText: { fontFamily: 'Inter-Medium', fontSize: 11, color: '#0f766e' },
  privacyPanel: { width: '100%', maxWidth: 340, borderRadius: 18, backgroundColor: COLORS.white, padding: 22, alignItems: 'center', gap: 12 },
  privacyIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#ccfbf1', alignItems: 'center', justifyContent: 'center' },
  privacyTitle: { fontFamily: 'Inter-Bold', fontSize: 17, color: '#0f172a' },
  privacyBody: { fontFamily: 'Inter-Regular', fontSize: 13, color: '#475569', textAlign: 'center', lineHeight: 19 },
  celebrationOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', zIndex: 50 },
  celebrationCard: { width: '88%', maxWidth: 340, borderRadius: 24, backgroundColor: COLORS.white, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  celebrationBand: { height: 8 },
  celebrationBody: { padding: 28, alignItems: 'center', gap: 8 },
  celebrationIcon: { width: 72, height: 72, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  celebrationTitle: { fontFamily: 'Inter-Black', fontSize: 27, color: '#0f172a' },
  celebrationSub: { fontFamily: 'Inter-Regular', fontSize: 14, color: '#64748b' },
  celebrationTrip: { fontFamily: 'Inter-Bold', fontSize: 16 },
  celebrationStarsRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  celebrationStars: { fontFamily: 'Inter-Black', fontSize: 54, color: '#f59e0b' },
  celebrationHint: { fontFamily: 'Inter-Regular', fontSize: 12.5, color: '#94a3b8' },
  celebrationBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: 16, paddingVertical: 15, alignSelf: 'stretch', marginTop: 10,
  },
  celebrationBtnText: { fontFamily: 'Inter-Black', fontSize: 16, color: COLORS.white },
  celebrationPage: { fontFamily: 'Inter-Regular', fontSize: 11, color: '#94a3b8' },
  celebrationFloating: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', zIndex: 60 },
  celebrationFloatingText: { fontFamily: 'Inter-Black', fontSize: 44, color: '#eab308', marginLeft: 10 },
  toastWrap: { position: 'absolute', bottom: 30, left: 0, right: 0, alignItems: 'center', zIndex: 70 },
  toast: { backgroundColor: 'rgba(15,23,42,0.92)', borderRadius: 13, paddingHorizontal: 16, paddingVertical: 11, maxWidth: '85%' },
  toastError: { backgroundColor: 'rgba(190,18,60,0.94)' },
  toastText: { fontFamily: 'Inter-Medium', fontSize: 12.5, color: COLORS.white, textAlign: 'center' },
});
