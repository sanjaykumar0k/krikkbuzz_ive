import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Gauge,
  Lock,
  Shield,
  Sparkles,
  Target,
  Users,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import type {
  CrowdConsensus,
  Match,
  PredictionBucket,
  PredictionInsights,
} from '@/lib/types';
import { cn } from '@/lib/utils';

type HistoryFilter = 'all' | 'exact' | 'pending' | 'missed';

const BUCKETS: Array<{
  value: PredictionBucket;
  label: string;
  subtitle: string;
  icon: typeof Shield;
  activeRing: string;
  barColor: string;
  badgeText: string;
  accentBg: string;
}> = [
  {
    value: '0-5',
    label: '0–5 Runs',
    subtitle: 'Tight spell',
    icon: Shield,
    activeRing: 'border-sky-400 bg-sky-500/15 shadow-lg shadow-sky-500/15',
    barColor: 'bg-sky-400',
    badgeText: 'text-sky-300',
    accentBg: 'bg-sky-400/15 text-sky-300',
  },
  {
    value: '6-10',
    label: '6–10 Runs',
    subtitle: 'Par scoring',
    icon: Gauge,
    activeRing: 'border-pitch-500 bg-pitch-500/15 shadow-lg shadow-pitch-500/20',
    barColor: 'bg-pitch-500',
    badgeText: 'text-pitch-400',
    accentBg: 'bg-pitch-500/15 text-pitch-400',
  },
  {
    value: '11+',
    label: '11+ Runs',
    subtitle: 'Big hitting',
    icon: Zap,
    activeRing: 'border-amber-400 bg-amber-400/15 shadow-lg shadow-amber-400/15',
    barColor: 'bg-amber-400',
    badgeText: 'text-amber-300',
    accentBg: 'bg-amber-400/15 text-amber-300',
  },
];

export function PredictionPanel({
  matchId,
  match,
  insights,
  liveConsensus,
  compact = false,
}: {
  matchId: string;
  match: Match;
  insights?: PredictionInsights;
  liveConsensus?: CrowdConsensus | null;
  compact?: boolean;
}) {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const ballsInCurrentOver = match.legalBalls % 6;
  const nextOpenOver = Math.min(
    match.totalOvers - 1,
    ballsInCurrentOver === 0 ? match.currentOver : match.currentOver + 1
  );
  const upcomingOvers =
    match.status === 'COMPLETED'
      ? []
      : [0, 1, 2]
          .map((offset) => nextOpenOver + offset)
          .filter((over) => over < match.totalOvers);

  const [targetOver, setTargetOver] = useState<number>(nextOpenOver);
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>('6-10');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');

  // Keep targetOver advancing automatically if the currently selected over locks.
  useEffect(() => {
    if (upcomingOvers.length > 0 && !upcomingOvers.includes(targetOver)) {
      setTargetOver(upcomingOvers[0]);
    }
  }, [nextOpenOver, match.currentInnings, targetOver, upcomingOvers.join(',')]);

  const predictionsQuery = useQuery({
    queryKey: ['predictions', matchId],
    queryFn: () => api.getPredictions(matchId),
    enabled: Boolean(user),
    refetchInterval: 8000,
  });

  const userPredictions = predictionsQuery.data?.predictions ?? [];
  const existingForTarget = userPredictions.find(
    (p) => p.innings === match.currentInnings && p.over === targetOver
  );

  // Use live WebSocket consensus if it matches the selected target over; else insights snapshot.
  const activeConsensus =
    liveConsensus &&
    liveConsensus.innings === match.currentInnings &&
    liveConsensus.over === targetOver
      ? liveConsensus
      : insights?.consensus &&
          insights.consensus.innings === match.currentInnings &&
          insights.consensus.over === targetOver
        ? insights.consensus
        : null;

  const submitMutation = useMutation({
    mutationFn: () =>
      api.submitPrediction(matchId, {
        innings: match.currentInnings,
        over: targetOver,
        bucket: selectedBucket,
      }),
    onSuccess: () => {
      toast.success(
        `Locked ${selectedBucket} runs for Innings ${match.currentInnings}, Over ${targetOver + 1}!`,
        { description: 'Exact call earns +10 pts · Adjacent earns +3 pts.' }
      );
      void queryClient.invalidateQueries({ queryKey: ['predictions', matchId] });
      void queryClient.invalidateQueries({ queryKey: ['prediction-insights', matchId] });
      void queryClient.invalidateQueries({ queryKey: ['leaderboard', matchId] });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError ? err.message : 'Failed to submit prediction.';
      toast.error(msg);
    },
  });

  const ballsRemainingToLock = ballsInCurrentOver === 0 ? 0 : 6 - ballsInCurrentOver;
  const filteredHistory = userPredictions.filter((p) => {
    if (historyFilter === 'exact') return p.isCorrect === true;
    if (historyFilter === 'pending') return p.points === null;
    if (historyFilter === 'missed') return p.points === 0;
    return true;
  });

  return (
    <Card className="relative overflow-hidden border-white/[0.09]">
      <div className="pointer-events-none absolute -right-20 -top-20 h-44 w-44 rounded-full bg-pitch-500/10 blur-3xl" />

      <CardHeader className="relative">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-pitch-500/15 text-pitch-400 border border-pitch-500/30">
            <Target className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <CardTitle>Over Prediction Arena</CardTitle>
            <p className="text-[11px] text-slate-400">
              Exact <span className="text-pitch-400 font-semibold">+10</span> ·
              Adjacent <span className="text-amber-300 font-semibold">+3</span> ·
              Miss <span className="text-slate-300 font-semibold">0</span>
            </p>
          </div>
        </div>
        {user && predictionsQuery.data && (
          <Badge variant="success" className="tabular-nums px-3 py-1">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {predictionsQuery.data.totalPoints} pts
          </Badge>
        )}
      </CardHeader>

      <CardContent className="relative space-y-4">
        {/* Live over lock countdown strip */}
        <div className="rounded-2xl border border-white/[0.06] bg-navy-900/75 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <Clock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              {ballsInCurrentOver === 0
                ? `Over ${nextOpenOver + 1} open now — lock before ball 1!`
                : `Over ${match.currentOver + 1} in play · Next opens in ${ballsRemainingToLock} ball${ballsRemainingToLock === 1 ? '' : 's'}`}
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {match.overs} ov · Innings {match.currentInnings}
            </span>
          </div>
          <div
            className="flex items-center gap-1.5"
            role="progressbar"
            aria-valuenow={ballsInCurrentOver}
            aria-valuemin={0}
            aria-valuemax={6}
            aria-label={`Current over progress: ${ballsInCurrentOver} of 6 legal balls bowled`}
          >
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className={cn(
                  'h-1.5 flex-1 rounded-full transition-all duration-300',
                  idx < ballsInCurrentOver
                    ? 'bg-gradient-to-r from-pitch-500 to-emerald-300 shadow-sm shadow-pitch-500/40'
                    : 'bg-navy-800'
                )}
              />
            ))}
          </div>
        </div>

        {/* Upcoming over selector pills */}
        {upcomingOvers.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5" role="group" aria-label="Choose upcoming over to predict">
            {upcomingOvers.map((overNum, idx) => {
              const alreadyPicked = userPredictions.some(
                (p) => p.innings === match.currentInnings && p.over === overNum
              );
              const active = targetOver === overNum;
              return (
                <button
                  key={overNum}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTargetOver(overNum)}
                  className={cn(
                    'shrink-0 inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch-500',
                    active
                      ? 'border-pitch-500 bg-pitch-500/15 text-white'
                      : 'border-navy-700 bg-navy-900/70 text-slate-300 hover:border-navy-600'
                  )}
                >
                  Over {overNum + 1}
                  {idx === 0 && !alreadyPicked && (
                    <span className="h-1.5 w-1.5 rounded-full bg-pitch-400 animate-pulse-live" />
                  )}
                  {alreadyPicked && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-pitch-400" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Main prediction action */}
        {!user ? (
          <EmptyState
            icon={<Lock className="h-5 w-5" />}
            title="Sign in to Lock Your Pick"
            description="Predict upcoming overs, see live crowd consensus, build win streaks, and climb the leaderboard."
            action={
              <Link to="/login">
                <Button size="sm">Login Now</Button>
              </Link>
            }
          />
        ) : upcomingOvers.length === 0 ? (
          <EmptyState
            icon={<Lock className="h-5 w-5" />}
            title="Predictions Closed"
            description="This match has concluded. Reset or wait for the next live innings."
          />
        ) : existingForTarget ? (
          <div className="rounded-2xl border border-pitch-500/40 bg-gradient-to-br from-pitch-500/15 to-navy-900/80 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pitch-500/20 text-pitch-400">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="text-xs flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-display text-sm font-bold text-white">
                    Locked: {existingForTarget.bucket} Runs
                  </p>
                  <Badge variant="success">Over {targetOver + 1}</Badge>
                </div>
                <p className="text-slate-300 mt-1 leading-relaxed">
                  You&apos;re in! Points (+10 exact, +3 adjacent) are awarded
                  automatically the moment Over {targetOver + 1} completes.
                </p>
              </div>
            </div>

            {activeConsensus && activeConsensus.totalVotes > 0 && (
              <div className="pt-2.5 border-t border-white/[0.08] space-y-1.5">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                  <Users className="h-3 w-3 text-pitch-400" aria-hidden="true" />
                  Live Fan Consensus · {activeConsensus.totalVotes} vote
                  {activeConsensus.totalVotes === 1 ? '' : 's'}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {BUCKETS.map((b) => {
                    const entry = activeConsensus.distribution.find(
                      (d) => d.bucket === b.value
                    );
                    const pct = entry?.percentage ?? 0;
                    return (
                      <div key={b.value} className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] tabular-nums">
                          <span className={b.badgeText}>{b.value}</span>
                          <span className="font-bold text-white">{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-navy-950 overflow-hidden">
                          <div
                            className={cn('h-full rounded-full transition-all duration-500', b.barColor)}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div
              className="grid grid-cols-3 gap-2.5"
              role="group"
              aria-label="Over runs prediction options"
            >
              {BUCKETS.map((b) => {
                const Icon = b.icon;
                const active = selectedBucket === b.value;
                const consensusEntry = activeConsensus?.distribution.find(
                  (d) => d.bucket === b.value
                );
                const pct = consensusEntry?.percentage ?? 0;

                return (
                  <button
                    key={b.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedBucket(b.value)}
                    className={cn(
                      'group relative flex flex-col items-center rounded-2xl border p-3 text-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch-500',
                      active
                        ? b.activeRing
                        : 'border-navy-700 bg-navy-900/70 hover:border-navy-500 hover:bg-navy-800/70'
                    )}
                  >
                    <div
                      className={cn(
                        'mb-2 flex h-8 w-8 items-center justify-center rounded-xl transition-transform group-hover:scale-105',
                        b.accentBg
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <p className="font-display text-sm font-extrabold text-white">
                      {b.label}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400 hidden sm:block">
                      {b.subtitle}
                    </p>

                    {activeConsensus && activeConsensus.totalVotes > 0 && (
                      <div className="mt-2.5 w-full space-y-1">
                        <div className="h-1 w-full rounded-full bg-navy-950/90 overflow-hidden">
                          <div
                            className={cn('h-full rounded-full transition-all duration-500', b.barColor)}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-[10px] font-semibold text-slate-400 tabular-nums">
                          {pct}% fans
                        </p>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {activeConsensus && (
              <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
                <Users className="h-3 w-3 text-pitch-400" aria-hidden="true" />
                {activeConsensus.totalVotes > 0
                  ? `${activeConsensus.totalVotes} live prediction${activeConsensus.totalVotes === 1 ? '' : 's'} placed on Over ${targetOver + 1}`
                  : `Be the first fan to predict Over ${targetOver + 1}!`}
              </p>
            )}

            <Button
              size="lg"
              className="w-full"
              onClick={() => submitMutation.mutate()}
              disabled={submitMutation.isPending}
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              {submitMutation.isPending
                ? 'Locking Pick…'
                : `Lock ${selectedBucket} Runs for Over ${targetOver + 1}`}
            </Button>
          </div>
        )}

        {/* Filterable prediction history */}
        {user && !compact && (
          <div className="pt-4 border-t border-white/[0.06] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Your Prediction History
              </p>
              <div className="flex items-center gap-1" role="group" aria-label="Filter prediction history">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'exact', label: 'Exact' },
                    { id: 'pending', label: 'Pending' },
                    { id: 'missed', label: 'Missed' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={historyFilter === f.id}
                    onClick={() => setHistoryFilter(f.id)}
                    className={cn(
                      'rounded-lg px-2 py-1 text-[10px] font-semibold transition-colors',
                      historyFilter === f.id
                        ? 'bg-pitch-500/20 text-pitch-400'
                        : 'text-slate-400 hover:bg-navy-800 hover:text-white'
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {predictionsQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : filteredHistory.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center">
                {userPredictions.length === 0
                  ? 'No predictions yet — lock your first pick above!'
                  : 'No predictions match this filter.'}
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {filteredHistory.map((pred) => (
                  <div
                    key={pred.id}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition-colors',
                      pred.isCorrect
                        ? 'border-pitch-500/30 bg-pitch-500/[0.06]'
                        : pred.points !== null && pred.points > 0
                          ? 'border-amber-400/25 bg-amber-400/[0.05]'
                          : 'border-white/[0.06] bg-navy-900/60'
                    )}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white">
                        Inn {pred.innings} · Over {pred.over + 1}
                      </p>
                      <p className="text-slate-400 mt-0.5 tabular-nums">
                        Pick: <strong className="text-slate-200">{pred.bucket}</strong>
                        {pred.actualRuns !== null && pred.actualRuns !== undefined && (
                          <>
                            {' '}
                            · Actual:{' '}
                            <strong className="text-white">
                              {pred.actualRuns} runs
                            </strong>{' '}
                            <span className="text-slate-500">
                              ({pred.actualBucket})
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    {pred.points === null ? (
                      <Badge variant="info">Pending</Badge>
                    ) : pred.isCorrect ? (
                      <Badge variant="success">+{pred.points} Exact</Badge>
                    ) : pred.points > 0 ? (
                      <Badge variant="warning">+{pred.points} Close</Badge>
                    ) : (
                      <Badge variant="muted">0 Miss</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
