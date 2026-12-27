import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Flame,
  Medal,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import { toast } from 'sonner';
import { PredictionPanel } from '@/components/match/PredictionPanel';
import { PredictionAnalytics } from '@/components/match/PredictionAnalytics';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useAuthStore } from '@/store/authStore';
import type {
  CrowdConsensus,
  LeaderboardEntry,
  PredictionsScoredEvent,
} from '@/lib/types';

export function PredictionsPage() {
  const matchId = 'demo';
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const [liveConsensus, setLiveConsensus] = useState<CrowdConsensus | null>(null);

  const matchQuery = useQuery({
    queryKey: ['match', matchId],
    queryFn: () => api.getMatch(matchId),
    refetchInterval: 4000,
  });

  const insightsQuery = useQuery({
    queryKey: ['prediction-insights', matchId, user?.id ?? 'guest'],
    queryFn: () => api.getPredictionInsights(matchId),
    refetchInterval: 6000,
  });

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard', matchId],
    queryFn: () => api.getLeaderboard(matchId),
    refetchInterval: 8000,
  });

  const handleLeaderboardUpdate = useCallback(
    (leaderboard: LeaderboardEntry[]) => {
      queryClient.setQueryData(['leaderboard', matchId], { leaderboard });
    },
    [matchId, queryClient]
  );

  const handleConsensus = useCallback((consensus: CrowdConsensus) => {
    setLiveConsensus(consensus);
  }, []);

  const handlePredictionsScored = useCallback(
    (event: PredictionsScoredEvent) => {
      void queryClient.invalidateQueries({ queryKey: ['predictions', matchId] });
      void queryClient.invalidateQueries({ queryKey: ['prediction-insights', matchId] });
      void queryClient.invalidateQueries({ queryKey: ['leaderboard', matchId] });

      if (user) {
        const myResult = event.results.find((r) => r.userId === user.id);
        if (myResult) {
          if (myResult.isCorrect) {
            toast.success(
              `BOOM! +${myResult.points} Exact Hit on Over ${event.over + 1}!`,
              { description: `Actual runs: ${event.actualRuns} (${event.actualBucket})` }
            );
          } else if (myResult.points > 0) {
            toast.info(
              `Close! +${myResult.points} pts on Over ${event.over + 1}`,
              { description: `Actual runs: ${event.actualRuns} (${event.actualBucket})` }
            );
          } else {
            toast(
              `Over ${event.over + 1} finished: ${event.actualRuns} runs (${event.actualBucket})`
            );
          }
        }
      }
    },
    [matchId, queryClient, user]
  );

  useMatchSocket({
    matchId,
    initialSince: 0,
    onBall: () => undefined,
    onLeaderboardUpdate: handleLeaderboardUpdate,
    onPredictionConsensus: handleConsensus,
    onPredictionsScored: handlePredictionsScored,
  });

  const stats = insightsQuery.data?.userStats;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Hero Header */}
      <section className="page-hero-gold relative overflow-hidden rounded-3xl p-6 sm:p-7">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-pitch-500/12 blur-3xl" />
        <div className="pointer-events-none absolute -left-24 -bottom-24 h-56 w-56 rounded-full bg-amber-400/10 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">
                <Target className="h-3.5 w-3.5" aria-hidden="true" />
                Live Prediction Arena
              </Badge>
              {stats && (
                <Badge variant="warning">
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  {stats.tier} Predictor
                </Badge>
              )}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              Predict the Next Over
            </h1>
            <p className="text-sm text-slate-300">
              Use live form trends and crowd consensus to call the next over&apos;s
              scoring bucket before ball 1 is bowled.
            </p>
          </div>

          {matchQuery.data?.match && (
            <div className="rounded-2xl border border-white/[0.08] bg-navy-950/75 px-5 py-3.5 text-right">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-pitch-400">
                {matchQuery.data.match.status === 'LIVE' ? '● Live Score' : matchQuery.data.match.status}
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                {matchQuery.data.match.battingTeam}{' '}
                {matchQuery.data.match.currentScore}/
                {matchQuery.data.match.wickets}
              </p>
              <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                {matchQuery.data.match.overs} ov · CRR{' '}
                {matchQuery.data.match.runRate.toFixed(2)}
              </p>
            </div>
          )}
        </div>

        {/* Personal KPI Strip (when logged in) */}
        {user && stats && (
          <div className="relative mt-6 pt-5 border-t border-white/[0.07] grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-white/[0.06] bg-navy-900/70 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-pitch-400" aria-hidden="true" />
                Total Points
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-pitch-400 tabular-nums">
                {stats.totalPoints}
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.06] bg-navy-900/70 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Medal className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                Live Rank
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                {stats.rank ? `#${stats.rank}` : '—'}{' '}
                <span className="text-xs font-medium text-slate-500">
                  / {Math.max(1, stats.totalPlayers)}
                </span>
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.06] bg-navy-900/70 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                Exact Accuracy
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                {stats.accuracy.toFixed(1)}%
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.06] bg-navy-900/70 p-3.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
                Hot Streak
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-amber-300 tabular-nums">
                {stats.currentStreak}{' '}
                <span className="text-xs font-medium text-slate-500">
                  (best {stats.bestStreak})
                </span>
              </p>
            </div>
          </div>
        )}
      </section>

      {matchQuery.isLoading ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-96 lg:col-span-7 rounded-2xl" />
          <Skeleton className="h-96 lg:col-span-5 rounded-2xl" />
        </div>
      ) : matchQuery.isError || !matchQuery.data?.match ? (
        <div className="glass-card rounded-2xl p-10 text-center space-y-3">
          <AlertCircle className="h-7 w-7 text-rose-400 mx-auto" />
          <p className="text-sm font-semibold text-white">
            Could not load match predictions
          </p>
          <Button size="sm" onClick={() => void matchQuery.refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 space-y-6">
            <PredictionPanel
              matchId={matchId}
              match={matchQuery.data.match}
              insights={insightsQuery.data}
              liveConsensus={liveConsensus}
            />
            <PredictionAnalytics
              insights={insightsQuery.data}
              isLoading={insightsQuery.isLoading}
            />
          </div>

          <div className="lg:col-span-5 space-y-5">
            <Card>
              <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
                <CardTitle className="text-base flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  Top 3 Standings
                </CardTitle>
                <Link
                  to="/leaderboard"
                  className="text-xs font-semibold text-pitch-400 hover:text-pitch-300 inline-flex items-center gap-1"
                >
                  Full Leaderboard
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {leaderboardQuery.isLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-11 rounded-xl" />
                    <Skeleton className="h-11 rounded-xl" />
                    <Skeleton className="h-11 rounded-xl" />
                  </div>
                ) : (leaderboardQuery.data?.leaderboard ?? []).slice(0, 3).length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    No scored predictions yet.
                  </p>
                ) : (
                  (leaderboardQuery.data?.leaderboard ?? []).slice(0, 3).map((entry, idx) => (
                    <div
                      key={entry.userId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#0D1117]/75 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`font-display text-sm font-black w-6 tabular-nums ${
                            idx === 0
                              ? 'text-amber-300'
                              : idx === 1
                                ? 'text-slate-300'
                                : 'text-orange-400'
                          }`}
                        >
                          #{entry.rank}
                        </span>
                        <span className="font-semibold text-white truncate">
                          {entry.username}
                        </span>
                      </div>
                      <span className="font-display text-sm font-extrabold text-pitch-400 tabular-nums shrink-0">
                        {entry.totalPoints} pts
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                  Scoring Rules
                </p>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between rounded-xl bg-pitch-500/10 border border-pitch-500/25 px-3 py-2">
                    <span className="text-pitch-300 font-semibold">Exact Bucket Match</span>
                    <span className="font-display font-extrabold text-pitch-400">+10 pts</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-amber-400/10 border border-amber-400/25 px-3 py-2">
                    <span className="text-amber-200 font-semibold">Adjacent Bucket</span>
                    <span className="font-display font-extrabold text-amber-300">+3 pts</span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-navy-900/70 border border-white/[0.06] px-3 py-2">
                    <span className="text-slate-400 font-medium">Off by 2 Buckets</span>
                    <span className="font-display font-extrabold text-slate-400">0 pts</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  One pick per over. Locks automatically when ball 1 is bowled.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
