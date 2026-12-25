import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { tasksAPI } from '@/api/tasks';
import { taskCompletionsAPI } from '@/api/taskCompletions';
import { tripsAPI } from '@/api/trips';
import { supabase } from '@/api/supabaseClient';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Star, Sparkles, ListTodo, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { AwardStarsDialog } from './AwardStarsDialog';
import { PICKER_ICON_MAP } from '@/components/common/AppearancePicker';
import { cn } from '@/lib/utils';
import { startOfWeek, endOfWeek, format } from 'date-fns';

export function TasksTab({ childId, profileId, childName = '', onUpdate, activeTrip = null, awardedById = null, onTripStarsAwarded, onManageTasks }) {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [awardingTask, setAwardingTask] = useState(null);
  const [showOneTimeAward, setShowOneTimeAward] = useState(false);
  // Map of task_id -> { status: 'pending' | 'approved', completionId }
  const [todayCompletionMap, setTodayCompletionMap] = useState({});

  useEffect(() => {
    if (profileId) loadData();
  }, [profileId, childId]);

  const loadData = async () => {
    try {
      setLoading(true);

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const weekStartISO = startOfWeek(new Date(), { weekStartsOn: 0 }).toISOString();
      const weekEndISO = endOfWeek(new Date(), { weekStartsOn: 0 }).toISOString();

      const [allTasks, recentCompletions] = await Promise.all([
        tasksAPI.getAllTasks(profileId),
        childId
          ? supabase
              .from('task_completions')
              .select('id, task_id, status, submitted_at')
              .eq('child_profile_id', childId)
              .in('status', ['pending', 'approved'])
              .gte('submitted_at', weekStartISO)
              .lte('submitted_at', weekEndISO)
              .order('submitted_at', { ascending: false })
              .then(({ data }) => data || [])
          : Promise.resolve([]),
      ]);

      const filtered = childId
        ? allTasks.filter(t =>
            (t.assignments || []).some(a => a.child_profile_id === childId)
          )
        : allTasks;

      setTasks(filtered);

      // Build map: task_id -> most recent completion this period
      const map = {};
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      for (const c of recentCompletions) {
        if (!c.task_id) continue;
        const existing = map[c.task_id];
        if (!existing) {
          map[c.task_id] = { status: c.status, completionId: c.id, submittedAt: c.submitted_at };
        }
      }

      // For daily tasks, only count today's completions as "awarded"
      // We'll filter at render time using task.reset_mode
      setTodayCompletionMap({ map, todayStr, weekStart: weekStartISO, weekEnd: weekEndISO, allCompletions: recentCompletions });
    } catch (error) {
      console.error('Error loading tasks:', error);
      toast.error('Failed to load tasks');
    } finally {
      setLoading(false);
    }
  };

  const getTaskCompletion = (task) => {
    if (!todayCompletionMap?.map) return null;
    const { map, todayStr, allCompletions } = todayCompletionMap;

    // For weekly tasks, check within the week
    if (task.reset_mode === 'weekly') {
      return map[task.id] || null;
    }

    // For daily/always_available tasks, only check today (convert UTC timestamp to local date)
    const todayCompletion = (allCompletions || [])
      .filter(c => c.task_id === task.id && c.submitted_at && format(new Date(c.submitted_at), 'yyyy-MM-dd') === todayStr)
      .sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at))[0];
    return todayCompletion ? { status: todayCompletion.status, completionId: todayCompletion.id } : null;
  };

  const handleApprove = async (completionId) => {
    try {
      await taskCompletionsAPI.approveCompletion(completionId);
      toast.success('Task approved!');
      loadData();
      if (onUpdate) onUpdate();
    } catch {
      toast.error('Failed to approve task');
    }
  };

  const handleReject = async (completionId) => {
    try {
      await taskCompletionsAPI.rejectCompletion(completionId);
      toast.success('Task rejected');
      loadData();
      if (onUpdate) onUpdate();
    } catch {
      toast.error('Failed to reject task');
    }
  };

  const handleDirectAward = async (stars, note) => {
    if (!childId) return;
    try {
      await taskCompletionsAPI.awardStarsDirectly(childId, stars, note, awardingTask?.id);
      toast.success(`Awarded ${stars} ${stars === 1 ? 'star' : 'stars'} to ${childName || 'child'}!`);
      setAwardingTask(null);
      loadData();
      if (onUpdate) onUpdate();
    } catch (error) {
      console.error('Error awarding stars:', error);
      toast.error('Failed to award stars');
    }
  };

  const handleOneTimeAward = async (stars, note) => {
    if (!childId) return;
    try {
      await taskCompletionsAPI.awardStarsDirectly(childId, stars, note, null);
      toast.success(`Awarded ${stars} ${stars === 1 ? 'star' : 'stars'} to ${childName || 'child'}!`);
      setShowOneTimeAward(false);
      if (onUpdate) onUpdate();
    } catch (error) {
      console.error('Error awarding stars:', error);
      toast.error('Failed to award stars');
    }
  };

  const [showTripAward, setShowTripAward] = useState(false);

  const handleTripAward = async (stars, note) => {
    if (!childId || !activeTrip) return;
    try {
      await tripsAPI.awardStars(activeTrip.id, childId, stars, note || null, awardedById);
      toast.success(`Awarded ${stars} trip ${stars === 1 ? 'star' : 'stars'} to ${childName || 'child'}!`);
      setShowTripAward(false);
      if (onTripStarsAwarded) onTripStarsAwarded();
      if (onUpdate) onUpdate();
    } catch (error) {
      console.error('Error awarding trip stars:', error);
      toast.error('Failed to award trip stars');
    }
  };

  const getSortOrder = (task) => {
    const completion = getTaskCompletion(task);
    if (completion?.status === 'pending') return 0;
    if (completion?.status === 'approved') return 2;
    return 1;
  };

  const sortedTasks = [...tasks].sort((a, b) => getSortOrder(a) - getSortOrder(b));

  if (loading) {
    return <div className="text-center py-8">Loading tasks...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Tasks</h3>
        <div className="flex items-center gap-1.5">
          {childId && (
            <Button
              size="sm"
              variant="outline"
              className="border-yellow-400 text-yellow-700 hover:bg-yellow-50"
              onClick={() => setShowOneTimeAward(true)}
            >
              <Sparkles className="h-4 w-4 text-yellow-500 shrink-0" />
              Award Stars
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => onManageTasks ? onManageTasks() : navigate('/Tasks')}>
            <ListTodo className="h-4 w-4 shrink-0" />
            Task Manager
          </Button>
        </div>
      </div>

      {tasks.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <div className="text-center py-8">
              <ListTodo className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-600 font-medium">No tasks yet</p>
              <p className="text-slate-400 text-sm mt-1">Create tasks using the task manager</p>
              <Button className="mt-4" size="sm" variant="outline" onClick={() => onManageTasks ? onManageTasks() : navigate('/Tasks')}>
                <ListTodo className="mr-2 h-4 w-4" />
                Task Manager
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {sortedTasks.map((task) => {
            const IconComp = PICKER_ICON_MAP[task.icon] || Star;
            const stars = task.star_reward || 1;
            const completion = getTaskCompletion(task);
            const isPending = completion?.status === 'pending';
            const isApproved = completion?.status === 'approved';

            return (
              <Card key={task.id} className={cn(isApproved && 'opacity-60')}>
                <CardContent className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{ backgroundColor: task.color || '#52A5CE' }}
                    >
                      <IconComp className="w-4 h-4 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={cn('font-semibold text-sm leading-tight truncate', isApproved ? 'line-through text-slate-400' : 'text-slate-900')}>
                        {task.title}
                      </p>
                      <span className="text-xs font-medium text-yellow-600 flex items-center gap-0.5 mt-0.5">
                        <Star className="w-3 h-3 fill-yellow-500" />
                        {stars} {stars === 1 ? 'star' : 'stars'}
                      </span>
                    </div>
                    {childId && (
                      isPending ? (
                        <div className="flex items-center gap-1 flex-shrink-0">
                          <span className="text-xs text-amber-600 font-medium mr-1">Needs approval</span>
                          <Button
                            size="icon"
                            className="h-7 w-7 bg-green-500 hover:bg-green-600"
                            onClick={() => handleApprove(completion.completionId)}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 border-red-300 text-red-500 hover:bg-red-50"
                            onClick={() => handleReject(completion.completionId)}
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ) : isApproved ? (
                        <Badge variant="outline" className="text-xs flex-shrink-0 border-green-300 text-green-600 bg-green-50">
                          Awarded
                        </Badge>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs flex-shrink-0"
                          style={{ color: '#ca8a04' }}
                          onClick={() => setAwardingTask(task)}
                        >
                          <Star className="w-3 h-3 mr-1 fill-yellow-500" />
                          Award
                        </Button>
                      )
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {childId && (
        <>
          <AwardStarsDialog
            open={!!awardingTask}
            onOpenChange={(val) => { if (!val) setAwardingTask(null); }}
            onAward={handleDirectAward}
            task={awardingTask}
            childName={childName}
          />

          <AwardStarsDialog
            open={showOneTimeAward}
            onOpenChange={setShowOneTimeAward}
            onAward={handleOneTimeAward}
            task={null}
            childName={childName}
          />

          {activeTrip && (
            <AwardStarsDialog
              open={showTripAward}
              onOpenChange={setShowTripAward}
              onAward={handleTripAward}
              task={null}
              childName={childName}
            />
          )}
        </>
      )}
    </div>
  );
}
