import { useState, useEffect } from 'react';
import { supabase } from '@/api/supabaseClient';
import { taskCompletionsAPI } from '@/api/taskCompletions';
import { rewardsAPI } from '@/api/rewards';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Star, Gift, CheckCircle, XCircle, Clock, Check, X, Plane, ShoppingBag } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { PICKER_ICON_MAP } from '@/components/common/AppearancePicker';
import { logHouseholdAction, AUDIT_ACTIONS } from '@/api/auditLog';
import { useAuth } from '@/contexts/AuthContext';
import { useProfile } from '@/contexts/ProfileContext';

function formatDateTime(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    + ' · '
    + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function formatTimeAgo(iso) {
  const now = new Date();
  const diffMs = now - new Date(iso);
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${Math.floor(diffHours / 24)}d ago`;
}

const TYPE_CONFIG = {
  pending: {
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    rowClass: 'bg-amber-50/60',
  },
  pending_cash_in: {
    icon: <ShoppingBag className="h-3.5 w-3.5 text-rose-500 shrink-0" />,
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    rowClass: 'bg-amber-50/60',
  },
  task_approved: {
    icon: <CheckCircle className="h-3.5 w-3.5 text-green-600 shrink-0" />,
    badgeClass: 'bg-green-100 text-green-800 border-green-200',
    rowClass: '',
  },
  task_rejected: {
    icon: <XCircle className="h-3.5 w-3.5 text-red-500 shrink-0" />,
    badgeClass: 'bg-red-100 text-red-800 border-red-200',
    rowClass: '',
  },
  stars_awarded: {
    icon: <Star className="h-3.5 w-3.5 text-yellow-500 fill-yellow-400 shrink-0" />,
    badgeClass: 'bg-yellow-100 text-yellow-800 border-yellow-200',
    rowClass: '',
  },
  reward_redeemed: {
    icon: <Gift className="h-3.5 w-3.5 text-blue-500 shrink-0" />,
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-200',
    rowClass: '',
  },
  spend_stars: {
    icon: <ShoppingBag className="h-3.5 w-3.5 text-rose-500 shrink-0" />,
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    rowClass: '',
  },
  trip_stars_banked: {
    icon: <Plane className="h-3.5 w-3.5 text-sky-500 shrink-0" />,
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    rowClass: '',
  },
};

function rowLabel(row) {
  if (row.type === 'pending') return 'Needs Review';
  if (row.type === 'pending_cash_in') return 'Needs Approval';
  if (row.type === 'task_approved') return row.reviewerName ? `Approved by ${row.reviewerName}` : 'Task Approved';
  if (row.type === 'task_rejected') return row.reviewerName ? `Rejected by ${row.reviewerName}` : 'Task Rejected';
  if (row.type === 'stars_awarded') return 'Stars Awarded';
  if (row.type === 'reward_redeemed') return 'Goal Claimed';
  if (row.type === 'spend_stars') return 'Spent at Store';
  if (row.type === 'trip_stars_banked') return row.isAutoBank ? 'Auto-banked' : 'Claimed Trip Stars';
  return '';
}

function PendingActions({ item, onApprove, onReject, onApproveCashIn, onRejectCashIn }) {
  const [note, setNote] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [acting, setActing] = useState(false);

  const isCashIn = item.type === 'pending_cash_in';

  const handle = async (fn) => {
    setActing(true);
    try { await fn(isCashIn ? item.redemptionId : item.completionId, note || null); }
    finally { setActing(false); }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 flex-wrap">
        <button
          disabled={acting}
          onClick={() => handle(isCashIn ? onRejectCashIn : onReject)}
          className="h-6 px-2.5 rounded-full text-xs font-medium text-red-600 bg-white border border-red-200 hover:bg-red-50 transition-colors flex items-center gap-1 disabled:opacity-50"
        >
          <X className="h-2.5 w-2.5" /> Reject
        </button>
        <button
          disabled={acting}
          onClick={() => handle(isCashIn ? onApproveCashIn : onApprove)}
          className="h-6 px-2.5 rounded-full text-xs font-medium text-white bg-green-500 hover:bg-green-600 transition-colors flex items-center gap-1 disabled:opacity-50"
        >
          <Check className="h-2.5 w-2.5" /> Approve
        </button>
        <button
          onClick={() => setShowNote(v => !v)}
          className="h-6 px-2 rounded-full text-xs text-slate-400 hover:text-slate-600 border border-slate-200 hover:bg-slate-50 transition-colors"
        >
          Note
        </button>
      </div>
      {showNote && (
        <Textarea
          placeholder="Add feedback (optional)..."
          value={note}
          onChange={e => setNote(e.target.value)}
          rows={2}
          className="resize-none text-xs py-1.5"
        />
      )}
    </div>
  );
}

const PAGE_SIZE = 10;

export function ActivityTab({ childId, child, onUpdate, isChildView = false }) {
  const { user } = useAuth();
  const { activeProfile } = useProfile();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    if (childId) {
      setVisibleCount(PAGE_SIZE);
      loadActivity();
    }
  }, [childId]);

  const loadActivity = async () => {
    try {
      setLoading(true);

      const [completionsResult, redemptionsResult, bankingResult] = await Promise.all([
        supabase
          .from('task_completions')
          .select('id, status, stars_earned, submitted_at, reviewed_at, reviewed_by, note, submission_notes, tasks(id, title, icon, color)')
          .eq('child_profile_id', childId)
          .order('submitted_at', { ascending: false })
          .limit(100),
        supabase
          .from('reward_redemptions')
          .select('id, status, requested_at, notes, metadata, rewards(title, star_cost)')
          .eq('child_profile_id', childId)
          .order('requested_at', { ascending: false })
          .limit(50),
        supabase
          .from('trip_star_awards')
          .select('id, stars, banked_at, trips(id, name)')
          .eq('child_profile_id', childId)
          .not('banked_at', 'is', null)
          .order('banked_at', { ascending: false })
          .limit(50),
      ]);

      const allCompletions = completionsResult.data || [];

      // Batch-fetch reviewer names via RPC (falls back to auth.users metadata)
      const reviewerIds = [...new Set(allCompletions.map(c => c.reviewed_by).filter(Boolean))];
      let reviewerNames = {};
      if (reviewerIds.length > 0) {
        const { data: reviewers } = await supabase.rpc('get_reviewer_names', { p_user_ids: reviewerIds });
        (reviewers || []).forEach(r => {
          reviewerNames[r.user_id] = r.display_name || 'Parent';
        });
      }

      const completionRows = allCompletions.map(c => {
        if (!c.tasks) {
          return {
            id: `tc-${c.id}`,
            type: 'stars_awarded',
            title: c.note || c.submission_notes || 'Direct star award',
            starsDelta: c.stars_earned || 0,
            time: c.submitted_at,
            completionId: c.id,
          };
        }
        if (c.status === 'pending') {
          return {
            id: `tc-${c.id}`,
            type: 'pending',
            title: c.tasks?.title || 'Task',
            taskIcon: c.tasks?.icon,
            taskColor: c.tasks?.color,
            starsDelta: c.stars_earned || 0,
            time: c.submitted_at,
            note: c.note || c.submission_notes,
            completionId: c.id,
          };
        }
        return {
          id: `tc-${c.id}`,
          type: c.status === 'approved' ? 'task_approved' : 'task_rejected',
          title: c.tasks?.title || 'Task',
          starsDelta: c.status === 'approved' ? (c.stars_earned || 0) : 0,
          time: c.submitted_at,
          reviewedAt: c.reviewed_at,
          reviewerName: c.reviewed_by ? (reviewerNames[c.reviewed_by] || 'Parent') : null,
          completionId: c.id,
        };
      });

      const redemptionRows = (redemptionsResult.data || []).map(r => {
        const isCashIn = r.metadata?.cash_in === true;
        const isInstantSpend = r.metadata?.instant_spend === true || isCashIn;
        const itemName = r.item_name || r.metadata?.item_name || r.notes || 'Store purchase';
        const storeName = r.store_name || r.metadata?.store_name;
        const starsFromTrip = r.stars_from_trip || r.metadata?.stars_from_trip || 0;
        const starsFromNormal = r.stars_from_normal || r.metadata?.stars_from_normal;

        if (isCashIn && r.status === 'pending') {
          return {
            id: `rr-${r.id}`,
            type: 'pending_cash_in',
            title: storeName ? `${itemName} at ${storeName}` : itemName,
            starsDelta: -(r.metadata?.stars_spent || 0),
            time: r.requested_at,
            storeName,
            starsFromTrip,
            starsFromNormal,
            redemptionId: r.id,
          };
        }

        return {
          id: `rr-${r.id}`,
          type: isInstantSpend ? 'spend_stars' : 'reward_redeemed',
          title: isInstantSpend
            ? (storeName ? `${itemName} at ${storeName}` : itemName)
            : (r.rewards?.title || 'Reward'),
          starsDelta: isInstantSpend
            ? -(r.metadata?.stars_spent || 0)
            : -(r.rewards?.star_cost || 0),
          time: r.requested_at,
          storeName,
          starsFromTrip,
          starsFromNormal,
        };
      });

      // Group banked trip star awards by trip + minute-bucketed banked_at time
      const bankingGroups = {};
      for (const award of bankingResult.data || []) {
        const tripName = award.trips?.name || 'Vacation';
        const minuteKey = award.banked_at?.slice(0, 16); // YYYY-MM-DDTHH:MM
        const key = `${award.trips?.id || 'unknown'}-${minuteKey}`;
        if (!bankingGroups[key]) {
          bankingGroups[key] = { tripName, stars: 0, time: award.banked_at, id: award.id };
        }
        bankingGroups[key].stars += award.stars;
      }
      const bankingRows = Object.entries(bankingGroups).map(([key, g]) => ({
        id: `tsa-${key}`,
        type: 'trip_stars_banked',
        title: `Stars banked from ${g.tripName}`,
        starsDelta: g.stars,
        time: g.time,
      }));

      const sorted = [...completionRows, ...redemptionRows, ...bankingRows].sort(
        (a, b) => new Date(b.time) - new Date(a.time)
      );

      // compute running balance — pending rows don't affect the balance display
      const currentBalance = child?.stars_balance ?? 0;
      let running = currentBalance;
      const withBalance = sorted.map(row => {
        const bal = running;
        if (row.type !== 'pending' && row.type !== 'pending_cash_in') running -= row.starsDelta;
        return { ...row, balanceAfter: bal };
      });

      setRows(withBalance);
    } catch (err) {
      console.error('Error loading activity:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (completionId, reviewNotes) => {
    try {
      await taskCompletionsAPI.approveCompletion(completionId, reviewNotes);
      const completionRow = rows.find(r => r.completionId === completionId);
      if (user && activeProfile?.id) {
        logHouseholdAction({
          profileId: activeProfile.id,
          userId: user.id,
          actorName: user.user_metadata?.full_name || user.email || 'Unknown',
          action: AUDIT_ACTIONS.APPROVE_TASK,
          entityType: 'task_completion',
          entityId: completionId,
          description: `Approved task: ${completionRow?.title || 'Task'} for ${child?.child_name || child?.display_name || 'child'}`,
        });
      }
      toast.success('Task approved!');
      await loadActivity();
      if (onUpdate) onUpdate();
    } catch (err) {
      console.error(err);
      toast.error('Failed to approve task');
    }
  };

  const handleReject = async (completionId, reviewNotes) => {
    try {
      await taskCompletionsAPI.rejectCompletion(completionId, reviewNotes);
      const completionRow = rows.find(r => r.completionId === completionId);
      if (user && activeProfile?.id) {
        logHouseholdAction({
          profileId: activeProfile.id,
          userId: user.id,
          actorName: user.user_metadata?.full_name || user.email || 'Unknown',
          action: AUDIT_ACTIONS.REJECT_TASK,
          entityType: 'task_completion',
          entityId: completionId,
          description: `Rejected task: ${completionRow?.title || 'Task'} for ${child?.child_name || child?.display_name || 'child'}`,
        });
      }
      toast.success('Task rejected');
      await loadActivity();
      if (onUpdate) onUpdate();
    } catch (err) {
      console.error(err);
      toast.error('Failed to reject task');
    }
  };

  const handleApproveCashIn = async (redemptionId) => {
    try {
      await rewardsAPI.approveCashIn(redemptionId, user?.id);
      const row = rows.find(r => r.redemptionId === redemptionId);
      toast.success(`Approved: ${row?.title || 'cash-in request'}`);
      await loadActivity();
      if (onUpdate) onUpdate();
    } catch (err) {
      console.error(err);
      toast.error(err.message || 'Failed to approve');
    }
  };

  const handleRejectCashIn = async (redemptionId, reason) => {
    try {
      await rewardsAPI.rejectCashIn(redemptionId, user?.id, reason);
      const row = rows.find(r => r.redemptionId === redemptionId);
      toast.success(`Rejected: ${row?.title || 'cash-in request'}`);
      await loadActivity();
      if (onUpdate) onUpdate();
    } catch (err) {
      console.error(err);
      toast.error('Failed to reject');
    }
  };

  if (loading) {
    return <div className="text-center py-8 text-slate-500">Loading activity...</div>;
  }

  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">Activity</h3>

      {rows.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <p className="text-center text-slate-500 py-8">No activity yet</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            {/* Mobile: card-style rows */}
            <div className="sm:hidden divide-y divide-slate-100">
              {rows.slice(0, visibleCount).map(row => {
                const cfg = TYPE_CONFIG[row.type];
                const isPending = row.type === 'pending' || row.type === 'pending_cash_in';
                return (
                  <div key={row.id} className={`px-3 py-3 ${cfg.rowClass}`}>
                    <div className="flex items-start gap-2">
                      {/* icon */}
                      {isPending ? (
                        <div
                          className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                          style={{ backgroundColor: row.taskColor || '#F59E0B' }}
                        >
                          {(() => { const I = PICKER_ICON_MAP[row.taskIcon] || Clock; return <I className="w-3.5 h-3.5 text-white" />; })()}
                        </div>
                      ) : (
                        <div className="mt-0.5 shrink-0">
                          {cfg.icon || <Clock className="h-3.5 w-3.5 text-slate-400" />}
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-1">
                          <span className="font-medium text-sm text-slate-900 leading-tight">{row.title}</span>
                          {row.starsDelta !== 0 && (
                            <span className={`text-xs font-bold shrink-0 ${row.starsDelta > 0 ? 'text-green-600' : 'text-red-500'}`}>
                              {row.starsDelta > 0 ? '+' : ''}{row.starsDelta}★
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(row.time)}
                          </span>
                          {isPending && (
                            <span className="text-[11px] text-amber-600 font-medium">
                              {formatTimeAgo(row.time)}
                            </span>
                          )}
                          <Badge variant="outline" className={`text-[10px] px-1.5 py-0 font-medium leading-5 ${cfg.badgeClass}`}>
                            {rowLabel(row)}
                          </Badge>
                          {!isPending && (
                            <span className="ml-auto flex items-center gap-1 text-[11px] text-slate-500">
                              <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                              <span className="font-medium text-slate-600">{row.balanceAfter}</span>
                            </span>
                          )}
                        </div>

                        {row.note && (
                          <p className="text-[11px] text-slate-500 italic">"{row.note}"</p>
                        )}

                        {row.type === 'spend_stars' && row.starsFromTrip > 0 && (
                          <p className="text-[11px] text-sky-600">
                            {row.starsFromNormal != null ? `${row.starsFromNormal} regular` : ''}{row.starsFromNormal != null && row.starsFromTrip > 0 ? ' + ' : ''}{row.starsFromTrip} trip {row.starsFromTrip === 1 ? 'star' : 'stars'}
                          </p>
                        )}

                        {isPending && !isChildView && (
                          <PendingActions item={row} onApprove={handleApprove} onReject={handleReject} onApproveCashIn={handleApproveCashIn} onRejectCashIn={handleRejectCashIn} />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop: table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-slate-50">
                    <th className="text-left px-4 py-3 font-medium text-slate-600 whitespace-nowrap">Date & Time</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Event</th>
                    <th className="text-left px-4 py-3 font-medium text-slate-600">Type</th>
                    <th className="text-right px-4 py-3 font-medium text-slate-600 whitespace-nowrap">Stars</th>
                    <th className="text-right px-4 py-3 font-medium text-slate-600 whitespace-nowrap">Balance</th>
                    {!isChildView && <th className="px-4 py-3"></th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, visibleCount).map((row, idx) => {
                    const cfg = TYPE_CONFIG[row.type];
                    const isPending = row.type === 'pending' || row.type === 'pending_cash_in';
                    const isLast = idx === Math.min(visibleCount, rows.length) - 1;
                    return (
                      <tr
                        key={row.id}
                        className={`${!isLast ? 'border-b' : ''} ${cfg.rowClass} transition-colors`}
                      >
                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap text-xs align-top">
                          <div>{formatDateTime(row.time)}</div>
                          {isPending && (
                            <div className="text-amber-600 font-medium">{formatTimeAgo(row.time)}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <div className="flex items-start gap-2">
                            {isPending ? (
                              <div
                                className="w-6 h-6 rounded flex items-center justify-center shrink-0 mt-0.5"
                                style={{ backgroundColor: row.taskColor || '#F59E0B' }}
                              >
                                {(() => { const I = PICKER_ICON_MAP[row.taskIcon] || Clock; return <I className="w-3 h-3 text-white" />; })()}
                              </div>
                            ) : (
                              <div className="mt-0.5">{cfg.icon}</div>
                            )}
                            <div>
                              <span className="font-medium text-slate-800">{row.title}</span>
                              {row.note && (
                                <p className="text-xs text-slate-400 italic mt-0.5">"{row.note}"</p>
                              )}
                              {row.type === 'spend_stars' && row.starsFromTrip > 0 && (
                                <p className="text-xs text-sky-600 mt-0.5">
                                  {row.starsFromNormal != null ? `${row.starsFromNormal} regular` : ''}{row.starsFromNormal != null && row.starsFromTrip > 0 ? ' + ' : ''}{row.starsFromTrip} trip {row.starsFromTrip === 1 ? 'star' : 'stars'}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <Badge variant="outline" className={`text-xs font-medium ${cfg.badgeClass}`}>
                            {rowLabel(row)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap align-top">
                          {row.starsDelta !== 0 ? (
                            <span className={`font-semibold ${row.starsDelta > 0 ? 'text-green-600' : 'text-red-500'}`}>
                              {row.starsDelta > 0 ? '+' : ''}{row.starsDelta}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap align-top">
                          {!isPending ? (
                            <span className="flex items-center justify-end gap-1 text-slate-700 font-medium">
                              <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />
                              {row.balanceAfter}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        {!isChildView && (
                          <td className="px-4 py-3 align-top">
                            {isPending && (
                              <PendingActions item={row} onApprove={handleApprove} onReject={handleReject} onApproveCashIn={handleApproveCashIn} onRejectCashIn={handleRejectCashIn} />
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {rows.length > visibleCount && (
        <div className="flex justify-center pt-1">
          <button
            onClick={() => setVisibleCount(c => c + PAGE_SIZE)}
            className="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 hover:border-slate-300 transition-colors"
          >
            Load more
          </button>
        </div>
      )}
    </div>
  );
}
