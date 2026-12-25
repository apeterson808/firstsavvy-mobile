import { supabase } from './supabase';

// Data contracts ported 1:1 from the web app (apeterson808/first-savvy src/api/*).
// The dual-ID rule: child profile navigation uses the profile id, but ALL
// child-data queries (tasks, rewards, completions, stars) use the
// child_profiles row id. Passing the wrong one silently returns empty lists.

export interface ChildTask {
  id: string;
  profile_id: string | null;
  title: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  star_reward: number | null;
  requires_approval: boolean | null;
  reset_mode: string | null;
  repeatable: boolean | null;
  frequency: string | null;
  is_active: boolean | null;
}

export interface ChildCompletion {
  id: string;
  task_id: string | null;
  status: string;
  stars_earned: number | null;
  note: string | null;
  submission_notes: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  tasks: {
    id: string;
    title: string;
    description: string | null;
    icon: string | null;
    color: string | null;
    star_reward: number | null;
  } | null;
}

export interface ChildReward {
  id: string;
  title: string;
  description: string | null;
  star_cost: number | null;
  icon: string | null;
  color: string | null;
  image_url: string | null;
  status: string | null;
  stock_quantity: number | null;
  redeemed_at: string | null;
}

export interface ChildProfileRow {
  id: string;
  child_name: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  avatar_url: string | null;
  date_of_birth: string | null;
  stars_balance: number | null;
  stars_pending: number | null;
  current_permission_level: number | null;
}

export async function fetchChildProfile(childProfileId: string): Promise<ChildProfileRow | null> {
  const { data, error } = await supabase
    .from('child_profiles')
    .select('id, child_name, first_name, last_name, display_name, avatar_url, date_of_birth, stars_balance, stars_pending, current_permission_level')
    .eq('id', childProfileId)
    .maybeSingle();
  if (error) throw error;
  return (data as ChildProfileRow | null) ?? null;
}

// Web: tasksAPI.getTasksByChild — tasks link to children through the
// task_assignments junction table (assigned_to_child_id is the legacy path).
export async function fetchTasksForChild(childProfileId: string): Promise<ChildTask[]> {
  const { data, error } = await supabase
    .from('task_assignments')
    .select(`
      task_id,
      tasks (
        id, profile_id, title, description, icon, color, star_reward,
        requires_approval, reset_mode, repeatable, frequency, is_active
      )
    `)
    .eq('child_profile_id', childProfileId)
    .eq('is_active', true)
    .eq('tasks.is_active', true);
  if (error) throw error;
  return ((data ?? []) as unknown as { tasks: ChildTask | null }[])
    .filter((row) => row.tasks)
    .map((row) => row.tasks as ChildTask);
}

// Web: rewardsAPI.getRewardsByChild
export async function fetchRewardsForChild(childProfileId: string): Promise<ChildReward[]> {
  const { data, error } = await supabase
    .from('rewards')
    .select('id, title, description, star_cost, icon, color, image_url, status, stock_quantity, redeemed_at')
    .eq('assigned_to_child_id', childProfileId)
    .eq('is_active', true)
    .order('star_cost', { ascending: true });
  if (error) throw error;
  return (data ?? []) as ChildReward[];
}

// Web: taskCompletionsAPI.getCompletions
export async function fetchCompletions(childProfileId: string): Promise<ChildCompletion[]> {
  const { data, error } = await supabase
    .from('task_completions')
    .select(`
      id, task_id, status, stars_earned, note, submission_notes,
      submitted_at, reviewed_at, reviewed_by,
      tasks ( id, title, description, icon, color, star_reward )
    `)
    .eq('child_profile_id', childProfileId)
    .order('submitted_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as ChildCompletion[];
}

// Web: taskCompletionsAPI.getChildStarBalance
export async function fetchStarBalance(childProfileId: string): Promise<{ stars_balance: number; stars_pending: number }> {
  const { data, error } = await supabase
    .from('child_profiles')
    .select('stars_balance, stars_pending')
    .eq('id', childProfileId)
    .single();
  if (error) throw error;
  return { stars_balance: data?.stars_balance ?? 0, stars_pending: data?.stars_pending ?? 0 };
}

// Web: taskCompletionsAPI.submitCompletion — writes BOTH note and
// submission_notes, and bumps stars_pending. Approval (parent side, RPC)
// is what moves stars into stars_balance.
export async function submitTaskCompletion(taskId: string, childProfileId: string, submissionNotes: string | null): Promise<void> {
  const { data: task, error: taskError } = await supabase
    .from('tasks')
    .select('star_reward')
    .eq('id', taskId)
    .single();
  if (taskError) throw taskError;

  const { error: insertError } = await supabase
    .from('task_completions')
    .insert({
      task_id: taskId,
      child_profile_id: childProfileId,
      stars_earned: task.star_reward,
      note: submissionNotes,
      submission_notes: submissionNotes,
      status: 'pending',
    });
  if (insertError) throw insertError;

  const { data: childData } = await supabase
    .from('child_profiles')
    .select('stars_pending')
    .eq('id', childProfileId)
    .single();

  await supabase
    .from('child_profiles')
    .update({ stars_pending: (childData?.stars_pending ?? 0) + (task.star_reward ?? 0) })
    .eq('id', childProfileId);
}

// Web: redeem via RPC redeem_reward(p_reward_id, p_child_profile_id)
export async function redeemGoal(rewardId: string, childProfileId: string): Promise<{ reward_title: string; stars_spent: number }> {
  const { data, error } = await supabase.rpc('redeem_reward', {
    p_reward_id: rewardId,
    p_child_profile_id: childProfileId,
  });
  if (error) throw error;
  return data as { reward_title: string; stars_spent: number };
}

// Web: rewardsAPI.cashInStars — pending redemption, stars are deducted when a parent approves.
export async function cashInStars(childProfileId: string, opts: { stars: number; itemName: string; storeName: string | null }): Promise<void> {
  const { data: child, error: childError } = await supabase
    .from('child_profiles')
    .select('stars_balance')
    .eq('id', childProfileId)
    .single();
  if (childError) throw childError;

  const normalBalance = child?.stars_balance ?? 0;
  if (normalBalance < opts.stars) {
    throw new Error(`Not enough stars. You have ${normalBalance}, but need ${opts.stars}.`);
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from('reward_redemptions')
    .insert({
      child_profile_id: childProfileId,
      reward_id: null,
      status: 'pending',
      requested_at: now,
      item_name: opts.itemName,
      store_name: opts.storeName,
      stars_from_normal: opts.stars,
      stars_from_trip: 0,
      trip_id: null,
      notes: opts.storeName ? `${opts.itemName} at ${opts.storeName}` : opts.itemName,
      metadata: {
        cash_in: true,
        item_name: opts.itemName,
        store_name: opts.storeName,
        stars_spent: opts.stars,
        stars_from_normal: opts.stars,
        stars_from_trip: 0,
      },
    });
  if (error) throw error;
}

// ─── Activity feed (web ActivityTab row building, child view = read-only) ────

export interface ActivityRow {
  id: string;
  type: 'pending' | 'pending_cash_in' | 'task_approved' | 'task_rejected' | 'stars_awarded' | 'reward_redeemed' | 'spend_stars' | 'trip_stars_banked';
  title: string;
  taskIcon?: string | null;
  taskColor?: string | null;
  starsDelta: number;
  time: string;
  note?: string | null;
  reviewerName?: string | null;
  balanceAfter: number;
}

export async function fetchActivity(childProfileId: string, currentBalance: number): Promise<ActivityRow[]> {
  const [completionsRes, redemptionsRes, bankingRes] = await Promise.all([
    supabase
      .from('task_completions')
      .select('id, status, stars_earned, submitted_at, reviewed_at, reviewed_by, note, submission_notes, tasks(id, title, icon, color)')
      .eq('child_profile_id', childProfileId)
      .order('submitted_at', { ascending: false })
      .limit(100),
    supabase
      .from('reward_redemptions')
      .select('id, status, requested_at, notes, metadata, rewards(title, star_cost)')
      .eq('child_profile_id', childProfileId)
      .order('requested_at', { ascending: false })
      .limit(50),
    supabase
      .from('trip_star_awards')
      .select('id, stars, banked_at, trips(id, name)')
      .eq('child_profile_id', childProfileId)
      .not('banked_at', 'is', null)
      .order('banked_at', { ascending: false })
      .limit(50),
  ]);

  const completions = (completionsRes.data ?? []) as unknown as ChildCompletion[];

  // Reviewer names via RPC (same as web); non-critical on failure.
  const reviewerIds = [...new Set(completions.map((c) => c.reviewed_by).filter(Boolean))] as string[];
  const reviewerNames: Record<string, string> = {};
  if (reviewerIds.length > 0) {
    try {
      const { data: reviewers } = await supabase.rpc('get_reviewer_names', { p_user_ids: reviewerIds });
      for (const r of reviewers ?? []) {
        reviewerNames[r.user_id] = r.display_name || 'Parent';
      }
    } catch {
      // fall back to "Parent"
    }
  }

  const completionRows: Omit<ActivityRow, 'balanceAfter'>[] = completions.map((c) => {
    if (!c.tasks) {
      return {
        id: `tc-${c.id}`,
        type: 'stars_awarded',
        title: c.note || c.submission_notes || 'Direct star award',
        starsDelta: c.stars_earned ?? 0,
        time: c.submitted_at ?? new Date().toISOString(),
      };
    }
    if (c.status === 'pending') {
      return {
        id: `tc-${c.id}`,
        type: 'pending',
        title: c.tasks.title || 'Task',
        taskIcon: c.tasks.icon,
        taskColor: c.tasks.color,
        starsDelta: c.stars_earned ?? 0,
        time: c.submitted_at ?? new Date().toISOString(),
        note: c.note || c.submission_notes,
      };
    }
    return {
      id: `tc-${c.id}`,
      type: c.status === 'approved' ? 'task_approved' : 'task_rejected',
      title: c.tasks.title || 'Task',
      starsDelta: c.status === 'approved' ? (c.stars_earned ?? 0) : 0,
      time: c.submitted_at ?? new Date().toISOString(),
      reviewerName: c.reviewed_by ? (reviewerNames[c.reviewed_by] || 'Parent') : null,
    };
  });

  type RedemptionRow = {
    id: string;
    status: string;
    requested_at: string | null;
    notes: string | null;
    metadata: Record<string, unknown> | null;
    rewards: { title: string; star_cost: number | null } | null;
  };
  const redemptionRows: Omit<ActivityRow, 'balanceAfter'>[] = ((redemptionsRes.data ?? []) as unknown as RedemptionRow[]).map((r) => {
    const meta = r.metadata ?? {};
    const isCashIn = meta.cash_in === true;
    const isInstantSpend = meta.instant_spend === true || isCashIn;
    const itemName = (meta.item_name as string) || r.notes || 'Store purchase';
    const storeName = (meta.store_name as string) || null;
    const title = isInstantSpend ? (storeName ? `${itemName} at ${storeName}` : itemName) : (r.rewards?.title || 'Reward');
    const delta = isInstantSpend ? -(Number(meta.stars_spent) || 0) : -(r.rewards?.star_cost ?? 0);

    if (isCashIn && r.status === 'pending') {
      return {
        id: `rr-${r.id}`,
        type: 'pending_cash_in',
        title: storeName ? `${itemName} at ${storeName}` : itemName,
        starsDelta: -(Number(meta.stars_spent) || 0),
        time: r.requested_at ?? new Date().toISOString(),
      };
    }
    return {
      id: `rr-${r.id}`,
      type: isInstantSpend ? 'spend_stars' : 'reward_redeemed',
      title,
      starsDelta: delta,
      time: r.requested_at ?? new Date().toISOString(),
    };
  });

  type BankedRow = { id: string; stars: number; banked_at: string | null; trips: { id: string; name: string } | null };
  const bankingGroups: Record<string, { tripName: string; stars: number; time: string }> = {};
  for (const award of (bankingRes.data ?? []) as unknown as BankedRow[]) {
    const tripName = award.trips?.name || 'Vacation';
    const minuteKey = award.banked_at?.slice(0, 16) ?? '';
    const key = `${award.trips?.id || 'unknown'}-${minuteKey}`;
    if (!bankingGroups[key]) {
      bankingGroups[key] = { tripName, stars: 0, time: award.banked_at ?? new Date().toISOString() };
    }
    bankingGroups[key].stars += award.stars;
  }
  const bankingRows: Omit<ActivityRow, 'balanceAfter'>[] = Object.entries(bankingGroups).map(([key, g]) => ({
    id: `tsa-${key}`,
    type: 'trip_stars_banked',
    title: `Stars banked from ${g.tripName}`,
    starsDelta: g.stars,
    time: g.time,
  }));

  const sorted = [...completionRows, ...redemptionRows, ...bankingRows].sort(
    (a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()
  );

  // Running balance, newest first; pending rows don't move the balance.
  let running = currentBalance;
  return sorted.map((row) => {
    const bal = running;
    if (row.type !== 'pending' && row.type !== 'pending_cash_in') running -= row.starsDelta;
    return { ...row, balanceAfter: bal };
  });
}

// Web: tripsAPI.getActiveTripsForChild + getTripStarTotals
export interface ActiveTrip {
  id: string;
  name: string;
  destination: string | null;
  color: string | null;
  start_date: string;
  end_date: string;
}

export async function fetchActiveTripForChild(childProfileId: string): Promise<{ trip: ActiveTrip | null; tripStars: number }> {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('trip_participants')
    .select(`
      child_profile_id,
      trips!inner ( id, name, destination, color, start_date, end_date, status, stars_enabled )
    `)
    .eq('child_profile_id', childProfileId)
    .eq('trips.status', 'active')
    .lte('trips.start_date', today)
    .gte('trips.end_date', today);
  if (error) return { trip: null, tripStars: 0 };

  const row = ((data ?? []) as unknown as { trips: (ActiveTrip & { stars_enabled: boolean | null })[] }[])[0];
  const trip = row?.trips?.[0];
  if (!trip || trip.stars_enabled === false) return { trip: null, tripStars: 0 };

  const { data: awards } = await supabase
    .from('trip_star_awards')
    .select('stars')
    .eq('trip_id', trip.id)
    .eq('child_profile_id', childProfileId);
  const tripStars = (awards ?? []).reduce((sum, a) => sum + (a.stars ?? 0), 0);
  return { trip, tripStars };
}

// Web: tripsAPI.getUnclaimedTripStarsForChild — completed trips with unbanked awards.
export async function fetchUnclaimedTrips(childProfileId: string): Promise<{ trip: ActiveTrip; totalStars: number }[]> {
  const { data, error } = await supabase
    .from('trip_star_awards')
    .select(`
      id, stars, banked_at,
      trips!inner ( id, name, destination, color, status )
    `)
    .eq('child_profile_id', childProfileId)
    .is('banked_at', null)
    .eq('trips.status', 'completed');
  if (error) return [];

  const tripMap: Record<string, { trip: ActiveTrip; totalStars: number }> = {};
  for (const award of (data ?? []) as unknown as { id: string; stars: number; trips: ActiveTrip }[]) {
    if (!tripMap[award.trips.id]) {
      tripMap[award.trips.id] = { trip: award.trips, totalStars: 0 };
    }
    tripMap[award.trips.id].totalStars += award.stars;
  }
  return Object.values(tripMap);
}

// Web: tripsAPI.bankStarsForChild — moves unbanked trip stars into stars_balance.
export async function claimTripStars(tripId: string, childProfileId: string): Promise<number> {
  const { data: awards, error } = await supabase
    .from('trip_star_awards')
    .select('id, stars')
    .eq('trip_id', tripId)
    .eq('child_profile_id', childProfileId)
    .is('banked_at', null);
  if (error) throw error;

  const totalStars = (awards ?? []).reduce((sum, a) => sum + (a.stars ?? 0), 0);
  if (totalStars <= 0) return 0;

  const { data: child } = await supabase
    .from('child_profiles')
    .select('stars_balance')
    .eq('id', childProfileId)
    .maybeSingle();

  const now = new Date().toISOString();
  await supabase
    .from('child_profiles')
    .update({ stars_balance: (child?.stars_balance ?? 0) + totalStars })
    .eq('id', childProfileId);
  await supabase
    .from('trip_star_awards')
    .update({ banked_at: now })
    .in('id', (awards ?? []).map((a) => a.id));

  return totalStars;
}
