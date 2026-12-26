import { Award, Medal, Trophy } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import type { LeaderboardEntry } from '@/lib/types';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

const AVATAR_GRADIENTS = [
  'from-pitch-500 to-emerald-400',
  'from-sky-500 to-blue-400',
  'from-amber-400 to-orange-400',
  'from-violet-500 to-purple-400',
  'from-rose-500 to-pink-400',
  'from-cyan-400 to-teal-400',
];

export function getLeaderboardInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function getLeaderboardAvatarGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % AVATAR_GRADIENTS.length;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

export function getPredictorTier(totalPoints: number, correctPredictions: number) {
  if (totalPoints >= 60 || correctPredictions >= 5) {
    return { label: 'Oracle', variant: 'warning' as const };
  }
  if (totalPoints >= 30 || correctPredictions >= 3) {
    return { label: 'Tactician', variant: 'info' as const };
  }
  if (totalPoints >= 10 || correctPredictions >= 1) {
    return { label: 'Analyst', variant: 'success' as const };
  }
  return { label: 'Rookie', variant: 'muted' as const };
}

export function LeaderboardTable({
  entries,
  isLoading,
  emptyTitle = 'No rankings yet',
  emptyDescription = 'Submit over predictions to appear on the live leaderboard once overs are scored.',
}: {
  entries: LeaderboardEntry[];
  isLoading: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const { user } = useAuthStore();

  return (
    <Card className="border-white/[0.09] overflow-hidden">
      <CardHeader className="py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-400/15 text-amber-300">
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <CardTitle>Live Prediction Standings</CardTitle>
        </div>
        <Badge variant="warning" className="tabular-nums">
          {entries.length} {entries.length === 1 ? 'Player' : 'Players'}
        </Badge>
      </CardHeader>

      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-5 space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<Trophy className="h-5 w-5" />}
              title={emptyTitle}
              description={emptyDescription}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="bg-navy-900/70 border-b border-white/[0.06] text-[10px] uppercase tracking-widest text-slate-400">
                  <th className="py-3 pl-5 pr-3">Rank</th>
                  <th className="py-3 px-3">Player</th>
                  <th className="py-3 px-3 text-right">Points</th>
                  <th className="py-3 px-3 text-right hidden sm:table-cell">
                    Exact / Total
                  </th>
                  <th className="py-3 pl-3 pr-5 text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {entries.map((entry) => {
                  const isMe = user?.id === entry.userId;
                  const tier = getPredictorTier(
                    entry.totalPoints,
                    entry.correctPredictions
                  );
                  const medalTone =
                    entry.rank === 1
                      ? 'text-amber-300'
                      : entry.rank === 2
                        ? 'text-slate-300'
                        : entry.rank === 3
                          ? 'text-orange-400'
                          : 'text-slate-500';

                  return (
                    <tr
                      key={entry.userId}
                      className={cn(
                        'transition-colors',
                        isMe
                          ? 'bg-pitch-500/12 hover:bg-pitch-500/15'
                          : entry.rank === 1
                            ? 'bg-amber-400/[0.04] hover:bg-amber-400/[0.07]'
                            : 'hover:bg-white/[0.025]'
                      )}
                    >
                      <td className="py-3.5 pl-5 pr-3 font-bold tabular-nums w-20">
                        <span className="inline-flex items-center gap-1.5">
                          {entry.rank <= 3 ? (
                            <Medal className={cn('h-4 w-4 shrink-0', medalTone)} aria-hidden="true" />
                          ) : null}
                          <span
                            className={cn(
                              'font-display text-sm',
                              entry.rank <= 3 ? 'text-white font-extrabold' : 'text-slate-400'
                            )}
                          >
                            #{entry.rank}
                          </span>
                        </span>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            aria-hidden="true"
                            className={cn(
                              'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-navy-950 shadow-md',
                              entry.rank === 1
                                ? 'bg-gradient-to-br from-amber-300 to-yellow-500 ring-2 ring-amber-400/40'
                                : `bg-gradient-to-br ${getLeaderboardAvatarGradient(entry.username)}`
                            )}
                          >
                            {getLeaderboardInitials(entry.username)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-white truncate">
                                {entry.username}
                              </span>
                              {isMe && (
                                <Badge variant="success" className="py-0 px-1.5 text-[9px]">
                                  You
                                </Badge>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-1 text-[10px] text-slate-400 mt-0.5">
                              <Award className="h-2.5 w-2.5 text-slate-500" aria-hidden="true" />
                              {tier.label}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right">
                        <span className="font-display text-lg font-extrabold text-pitch-400 tabular-nums">
                          {entry.totalPoints}
                        </span>
                        <span className="block text-[10px] text-slate-500">pts</span>
                      </td>

                      <td className="py-3.5 px-3 text-right text-slate-300 tabular-nums hidden sm:table-cell">
                        <span className="font-semibold text-white">
                          {entry.correctPredictions}
                        </span>{' '}
                        <span className="text-slate-500">/ {entry.totalPredictions}</span>
                      </td>

                      <td className="py-3.5 pl-3 pr-5 text-right w-36">
                        <div className="flex flex-col items-end gap-1">
                          <span className="text-xs font-bold text-slate-200 tabular-nums">
                            {entry.accuracy.toFixed(1)}%
                          </span>
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-navy-800">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all duration-500',
                                entry.accuracy >= 60
                                  ? 'bg-pitch-500'
                                  : entry.accuracy >= 30
                                    ? 'bg-amber-400'
                                    : 'bg-sky-400'
                              )}
                              style={{ width: `${Math.min(100, Math.max(0, entry.accuracy))}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
