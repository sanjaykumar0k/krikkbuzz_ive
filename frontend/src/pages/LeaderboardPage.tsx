import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  Crown,
  Medal,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import {
  LeaderboardTable,
  getLeaderboardAvatarGradient,
  getLeaderboardInitials,
  getPredictorTier,
} from '@/components/match/LeaderboardTable';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useAuthStore } from '@/store/authStore';
import type { LeaderboardEntry } from '@/lib/types';
import { cn } from '@/lib/utils';

function PodiumCard({
  entry,
  position,
  isCurrentUser,
}: {
  entry: LeaderboardEntry;
  position: 1 | 2 | 3;
  isCurrentUser: boolean;
}) {
  const tier = getPredictorTier(entry.totalPoints, entry.correctPredictions);
  const styles =
    position === 1
      ? {
          wrap: 'md:order-2 md:-translate-y-4 border-amber-400/45 bg-gradient-to-b from-amber-400/15 via-navy-900/90 to-navy-950/95 shadow-2xl shadow-amber-400/10',
          ring: 'bg-gradient-to-br from-amber-300 to-yellow-500 ring-4 ring-amber-400/35',
          badge: 'bg-amber-400/20 text-amber-300 border-amber-400/40',
          height: 'py-7',
        }
      : position === 2
        ? {
            wrap: 'md:order-1 border-slate-300/25 bg-gradient-to-b from-slate-300/10 via-navy-900/90 to-navy-950/95',
            ring: 'bg-gradient-to-br from-slate-200 to-slate-400 ring-4 ring-slate-300/25',
            badge: 'bg-slate-300/15 text-slate-200 border-slate-300/30',
            height: 'py-6',
          }
        : {
            wrap: 'md:order-3 border-orange-400/30 bg-gradient-to-b from-orange-400/10 via-navy-900/90 to-navy-950/95',
            ring: `bg-gradient-to-br ${getLeaderboardAvatarGradient(entry.username)} ring-4 ring-orange-400/25`,
            badge: 'bg-orange-400/15 text-orange-300 border-orange-400/35',
            height: 'py-6',
          };

  return (
    <div
      className={cn(
        'relative rounded-3xl border px-5 text-center transition-transform hover:-translate-y-1',
        styles.wrap,
        styles.height
      )}
    >
      {position === 1 && (
        <Crown
          className="h-6 w-6 text-amber-300 mx-auto mb-2 drop-shadow"
          aria-hidden="true"
        />
      )}
      <div
        className={cn(
          'mx-auto flex h-14 w-14 items-center justify-center rounded-full text-base font-extrabold text-navy-950 shadow-xl',
          styles.ring
        )}
      >
        {getLeaderboardInitials(entry.username)}
      </div>

      <div className="mt-3 flex items-center justify-center gap-1.5 flex-wrap">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
            styles.badge
          )}
        >
          <Medal className="h-3 w-3" aria-hidden="true" />
          #{position}
        </span>
        {isCurrentUser && (
          <Badge variant="success" className="py-0 px-1.5 text-[9px]">
            You
          </Badge>
        )}
      </div>

      <h3 className="mt-2 font-display text-base font-extrabold text-white truncate">
        {entry.username}
      </h3>
      <p className="text-[11px] text-slate-400">{tier.label}</p>

      <div className="mt-4 flex items-baseline justify-center gap-1">
        <span className="font-display text-3xl font-extrabold text-pitch-400 tabular-nums">
          {entry.totalPoints}
        </span>
        <span className="text-xs font-semibold text-slate-400">pts</span>
      </div>

      <div className="mt-3 flex items-center justify-center gap-3 text-[11px] text-slate-300 tabular-nums">
        <span>
          <strong className="text-white">{entry.correctPredictions}</strong>/
          {entry.totalPredictions} exact
        </span>
        <span className="text-slate-600">•</span>
        <span>{entry.accuracy.toFixed(1)}%</span>
      </div>
    </div>
  );
}

export function LeaderboardPage() {
  const matchId = 'demo';
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const [search, setSearch] = useState('');

  const matchQuery = useQuery({
    queryKey: ['match', matchId],
    queryFn: () => api.getMatch(matchId),
    refetchInterval: 6000,
  });

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard', matchId],
    queryFn: () => api.getLeaderboard(matchId),
    refetchInterval: 10000,
  });

  const handleLeaderboardUpdate = useCallback(
    (leaderboard: LeaderboardEntry[]) => {
      queryClient.setQueryData(['leaderboard', matchId], { leaderboard });
    },
    [matchId, queryClient]
  );

  const { connectionState } = useMatchSocket({
    matchId,
    initialSince: 0,
    onBall: () => undefined,
    onLeaderboardUpdate: handleLeaderboardUpdate,
  });

  const entries = leaderboardQuery.data?.leaderboard ?? [];
  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => e.username.toLowerCase().includes(q));
  }, [entries, search]);

  const topThree = entries.slice(0, 3);
  const leaderPoints = entries[0]?.totalPoints ?? 0;
  const avgAccuracy =
    entries.length > 0
      ? entries.reduce((sum, e) => sum + e.accuracy, 0) / entries.length
      : 0;
  const totalPredictions = entries.reduce(
    (sum, e) => sum + e.totalPredictions,
    0
  );
  const myEntry = user ? entries.find((e) => e.userId === user.id) : undefined;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      {/* Championship Hero Header */}
      <section className="page-hero-gold relative overflow-hidden rounded-3xl p-6 sm:p-7">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-amber-400/12 blur-3xl" />
        <div className="pointer-events-none absolute -left-24 -bottom-24 h-56 w-56 rounded-full bg-pitch-500/12 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="space-y-2 max-w-xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="warning">
                <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                Championship Standings
              </Badge>
              <Badge variant={connectionState === 'live' ? 'live' : 'muted'}>
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    connectionState === 'live'
                      ? 'bg-rose-400 animate-pulse-live'
                      : 'bg-slate-400'
                  )}
                />
                {connectionState === 'live' ? 'Live Sync' : connectionState}
              </Badge>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              Live Leaderboard
            </h1>
            <p className="text-sm text-slate-300">
              Rankings recalculate instantly over WebSocket the moment each over
              completes and predictions are scored.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {matchQuery.data?.match && (
              <div className="rounded-2xl border border-white/[0.08] bg-navy-950/75 px-4 py-2.5 text-right">
                <p className="text-[10px] font-bold uppercase tracking-widest text-pitch-400">
                  ● {matchQuery.data.match.battingTeam}
                </p>
                <p className="font-display text-xl font-extrabold text-white tabular-nums">
                  {matchQuery.data.match.currentScore}/
                  {matchQuery.data.match.wickets}{' '}
                  <span className="text-xs font-semibold text-slate-400">
                    ({matchQuery.data.match.overs} ov)
                  </span>
                </p>
              </div>
            )}
            <Link to="/predictions">
              <Button size="md">
                <Target className="h-4 w-4" aria-hidden="true" />
                Predict Next Over
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="relative mt-6 pt-5 border-t border-white/[0.07] grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-white/[0.06] bg-navy-900/70 p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              Players
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
              {entries.length}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.06] bg-navy-900/70 p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Crown className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Leader Score
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-amber-300 tabular-nums">
              {leaderPoints} <span className="text-xs font-medium text-slate-500">pts</span>
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.06] bg-navy-900/70 p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <TrendingUp className="h-3.5 w-3.5 text-pitch-400" aria-hidden="true" />
              Avg Accuracy
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-pitch-400 tabular-nums">
              {avgAccuracy.toFixed(1)}%
            </p>
          </div>
          <div className="rounded-2xl border border-white/[0.06] bg-navy-900/70 p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
              Total Picks
            </p>
            <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
              {totalPredictions}
            </p>
          </div>
        </div>
      </section>

      {/* Personal Rank Spotlight */}
      {user && myEntry && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-pitch-500/35 bg-gradient-to-r from-pitch-500/15 via-navy-900/90 to-navy-950/90 px-5 py-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-pitch-500/20 text-pitch-400 font-display text-base font-extrabold tabular-nums">
              #{myEntry.rank}
            </div>
            <div>
              <p className="text-sm font-bold text-white">
                Your Standing · {myEntry.totalPoints} pts
              </p>
              <p className="text-xs text-slate-300 tabular-nums">
                {myEntry.correctPredictions}/{myEntry.totalPredictions} exact ·{' '}
                {myEntry.accuracy.toFixed(1)}% accuracy
                {myEntry.rank > 1 && (
                  <span className="text-amber-300 ml-2">
                    ({Math.max(0, leaderPoints - myEntry.totalPoints)} pts behind #1)
                  </span>
                )}
              </p>
            </div>
          </div>
          <Link to="/predictions">
            <Button size="sm">Boost Rank</Button>
          </Link>
        </div>
      )}

      {/* Top 3 Champions Podium */}
      {leaderboardQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-56 rounded-3xl" />
          <Skeleton className="h-64 rounded-3xl" />
          <Skeleton className="h-56 rounded-3xl" />
        </div>
      ) : topThree.length > 0 ? (
        <section aria-label="Top three predictors podium" className="grid gap-4 md:grid-cols-3 md:items-end pt-2">
          {topThree.map((entry, idx) => (
            <PodiumCard
              key={entry.userId}
              entry={entry}
              position={(idx + 1) as 1 | 2 | 3}
              isCurrentUser={user?.id === entry.userId}
            />
          ))}
        </section>
      ) : null}

      {/* Search bar + full table */}
      <div className="space-y-4">
        {entries.length > 0 && (
          <div className="relative max-w-sm">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player name…"
              aria-label="Search leaderboard players"
              className="pl-10 h-10"
            />
          </div>
        )}

        {leaderboardQuery.isError ? (
          <div className="glass-card rounded-2xl p-10 text-center space-y-3">
            <AlertCircle className="h-7 w-7 text-rose-400 mx-auto" />
            <p className="text-sm font-semibold text-white">
              Unable to load leaderboard
            </p>
            <Button size="sm" onClick={() => void leaderboardQuery.refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <LeaderboardTable
            entries={filteredEntries}
            isLoading={leaderboardQuery.isLoading}
            emptyTitle={search.trim() ? 'No matching players' : 'No rankings yet'}
            emptyDescription={
              search.trim()
                ? `No player matches "${search.trim()}". Try another search term.`
                : 'Submit over predictions to appear on the live leaderboard once overs are scored.'
            }
          />
        )}
      </div>
    </div>
  );
}
