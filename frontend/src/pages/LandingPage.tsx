import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BarChart3,
  Bot,
  BrainCircuit,
  Flame,
  MessageSquare,
  Radio,
  ShieldCheck,
  Target,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/authStore';
import { cn, getBallBadgeClass, getBallLabel, getTeamMeta } from '@/lib/utils';

const TURNING_POINT_TONE: Record<string, string> = {
  wicket: 'border-rose-500/35 bg-rose-500/10 text-rose-300',
  six: 'border-amber-400/35 bg-amber-400/10 text-amber-300',
  biggest_over: 'border-pitch-500/35 bg-pitch-500/10 text-pitch-400',
  milestone: 'border-sky-400/35 bg-sky-500/10 text-sky-300',
  over_recap: 'border-slate-500/35 bg-slate-500/10 text-slate-300',
};

export function LandingPage() {
  const { user } = useAuthStore();

  const matchesQuery = useQuery({
    queryKey: ['matches'],
    queryFn: api.getMatches,
    refetchInterval: 4000,
  });

  const matches = matchesQuery.data?.matches ?? [];
  const featured = matches.find((m) => m.id === 'demo') ?? matches[0];
  const matchId = featured?.id ?? 'demo';

  const winProbQuery = useQuery({
    queryKey: ['win-probability', matchId],
    queryFn: () => api.getWinProbability(matchId),
    enabled: Boolean(featured),
    refetchInterval: 6000,
  });

  const predictorQuery = useQuery({
    queryKey: ['prediction-analytics', matchId],
    queryFn: () => api.getPredictionAnalytics(matchId),
    enabled: Boolean(featured),
    refetchInterval: 8000,
  });

  const highlightsQuery = useQuery({
    queryKey: ['highlights', matchId],
    queryFn: () => api.getHighlights(matchId),
    enabled: Boolean(featured),
    refetchInterval: 8000,
  });

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard', matchId],
    queryFn: () => api.getLeaderboard(matchId),
    enabled: Boolean(featured),
    refetchInterval: 10000,
  });

  const fanZoneQuery = useQuery({
    queryKey: ['fanzone', matchId],
    queryFn: () => api.getFanZone(matchId),
    enabled: Boolean(featured),
    refetchInterval: 10000,
  });

  const battingMeta = featured ? getTeamMeta(featured.battingTeam) : null;
  const bowlingMeta = featured ? getTeamMeta(featured.bowlingTeam) : null;
  const recentBalls = [...(featured?.lastSixBalls ?? [])].reverse();
  const winProb = winProbQuery.data;
  const predictor = predictorQuery.data;
  const highlights = highlightsQuery.data;
  const topFive = leaderboardQuery.data?.leaderboard.slice(0, 5) ?? [];

  const maxBalls = featured ? featured.totalOvers * 6 : 120;
  const ballsLeft = featured ? Math.max(0, maxBalls - featured.legalBalls) : 0;
  const runsNeeded =
    featured && featured.targetScore !== null
      ? Math.max(0, featured.targetScore - featured.currentScore)
      : null;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-4 sm:px-6 lg:px-8 space-y-5">
      {/* ── Top Live Score Strip (Cricbuzz / ESPNcricinfo style) ── */}
      <section aria-label="Live score strip" className="overflow-x-auto pb-1">
        {matchesQuery.isLoading ? (
          <div className="flex gap-3">
            <Skeleton className="h-24 w-72 shrink-0 rounded-2xl" />
            <Skeleton className="h-24 w-72 shrink-0 rounded-2xl" />
          </div>
        ) : (
          <div className="flex items-stretch gap-3 min-w-max">
            {matches.map((m) => {
              const isFeatured = m.id === featured?.id;
              return (
                <Link
                  key={m.id}
                  to={m.id === 'demo' ? '/live' : `/matches/${m.id}`}
                  className={cn(
                    'w-72 shrink-0 rounded-2xl border p-3.5 transition-colors flex flex-col justify-between gap-2',
                    isFeatured
                      ? 'border-pitch-500/50 bg-[#161D27]'
                      : 'border-white/[0.08] bg-[#11161E] hover:border-pitch-500/40'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          m.status === 'LIVE'
                            ? 'bg-rose-500 animate-pulse-live'
                            : 'bg-slate-400'
                        )}
                      />
                      {m.status === 'LIVE' ? 'LIVE' : m.status.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] text-slate-500 truncate">
                      {m.totalOvers} Ov · Inn {m.currentInnings}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white truncate">{m.battingTeam}</span>
                      <span className="font-display font-extrabold text-pitch-400 tabular-nums">
                        {m.currentScore}/{m.wickets}{' '}
                        <span className="text-[10px] font-medium text-slate-400">
                          ({m.overs})
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-slate-400">
                      <span className="truncate">{m.bowlingTeam}</span>
                      <span className="text-[11px] tabular-nums">
                        {m.firstInningsScore !== null && m.currentInnings === 2
                          ? `${m.firstInningsScore}/${m.firstInningsWickets ?? 0}`
                          : `CRR ${m.runRate.toFixed(2)}`}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}

            {/* Match Stats Pill Card */}
            {highlights && (
              <div className="w-56 shrink-0 rounded-2xl border border-white/[0.08] bg-[#11161E] p-3.5 flex flex-col justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Match Totals
                </span>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <p className="font-display text-lg font-black text-sky-300 tabular-nums">
                      {highlights.stats.totalFours}
                    </p>
                    <p className="text-[10px] text-slate-500">4s</p>
                  </div>
                  <div>
                    <p className="font-display text-lg font-black text-amber-300 tabular-nums">
                      {highlights.stats.totalSixes}
                    </p>
                    <p className="text-[10px] text-slate-500">6s</p>
                  </div>
                  <div>
                    <p className="font-display text-lg font-black text-rose-400 tabular-nums">
                      {highlights.stats.totalWickets}
                    </p>
                    <p className="text-[10px] text-slate-500">Wkts</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ── Main Sports Editorial Grid (8 Main + 4 Side Rail) ── */}
      <div className="grid gap-5 lg:grid-cols-12 items-start">
        {/* LEFT MAIN COLUMN */}
        <div className="lg:col-span-8 space-y-5">
          {/* Featured Live Match Broadcast Card */}
          <section className="page-hero-gold relative overflow-hidden rounded-3xl p-5 sm:p-6">
            {matchesQuery.isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-14 w-64" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : matchesQuery.isError || !featured ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm font-semibold text-rose-300">
                  Unable to load live match data.
                </p>
                <Button size="sm" onClick={() => void matchesQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Match Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={featured.status === 'LIVE' ? 'live' : 'warning'}>
                      {featured.status === 'LIVE' && (
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse-live" />
                      )}
                      {featured.status}
                    </Badge>
                    <h1 className="text-sm font-bold text-white">{featured.name}</h1>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
                    <span>Inn {featured.currentInnings}</span>
                    <span>·</span>
                    <span>CRR <strong className="text-pitch-400">{featured.runRate.toFixed(2)}</strong></span>
                    {featured.requiredRunRate !== null && (
                      <>
                        <span>·</span>
                        <span>RRR <strong className="text-sky-300">{featured.requiredRunRate.toFixed(2)}</strong></span>
                      </>
                    )}
                  </div>
                </div>

                {/* Big Score + Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    {battingMeta && bowlingMeta && (
                      <div className="flex items-center -space-x-2 shrink-0">
                        <div
                          className={cn(
                            'relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-black text-navy-950 ring-2 ring-[#161D27]',
                            battingMeta.accent
                          )}
                        >
                          {battingMeta.short}
                        </div>
                        <div
                          className={cn(
                            'flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-[11px] font-black text-navy-950 opacity-85 ring-2 ring-[#161D27]',
                            bowlingMeta.accent
                          )}
                        >
                          {bowlingMeta.short}
                        </div>
                      </div>
                    )}
                    <div>
                      <div className="flex items-baseline gap-2.5 flex-wrap">
                        <span className="font-display text-4xl sm:text-5xl font-black text-white tabular-nums leading-none">
                          {featured.currentScore}/{featured.wickets}
                        </span>
                        <span className="text-base sm:text-lg font-bold text-slate-300 tabular-nums">
                          {featured.overs}{' '}
                          <span className="text-xs font-medium text-slate-500">
                            / {featured.totalOvers} ov
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 tabular-nums">
                        {runsNeeded !== null && featured.targetScore !== null ? (
                          <>
                            <strong className="text-white">{featured.battingTeam}</strong> need{' '}
                            <strong className="text-pitch-400">{runsNeeded} runs</strong> from{' '}
                            <strong className="text-white">{ballsLeft} balls</strong>{' '}
                            <span className="text-slate-500">(Target {featured.targetScore})</span>
                          </>
                        ) : (
                          <>
                            <strong className="text-white">{featured.battingTeam}</strong> batting ·{' '}
                            {ballsLeft} balls remaining
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Link to={featured.id === 'demo' ? '/live' : `/matches/${featured.id}`}>
                      <Button size="md">
                        <Radio className="h-4 w-4" aria-hidden="true" />
                        Watch Live
                      </Button>
                    </Link>
                    <Link to="/predictions">
                      <Button variant="outline" size="md">
                        <Target className="h-4 w-4 text-amber-300" aria-hidden="true" />
                        Predict
                      </Button>
                    </Link>
                  </div>
                </div>

                {/* Inline Win Probability Bar (real statistical engine) */}
                {winProb && (
                  <div className="rounded-2xl border border-white/[0.07] bg-[#0D1117]/80 px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                      <span className="text-pitch-400">
                        {winProb.teamA} {Math.round(winProb.teamAProbability)}%
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                        Win Probability
                      </span>
                      <span className="text-sky-300">
                        {Math.round(winProb.teamBProbability)}% {winProb.teamB}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full overflow-hidden flex bg-[#1E293B]">
                      <div
                        className="h-full bg-pitch-500 transition-all duration-500"
                        style={{ width: `${Math.round(winProb.teamAProbability)}%` }}
                      />
                      <div
                        className="h-full bg-sky-400 transition-all duration-500"
                        style={{ width: `${Math.round(winProb.teamBProbability)}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Crease & Last 6 Row */}
                <div className="grid gap-3 sm:grid-cols-12 sm:items-center">
                  <div className="sm:col-span-6 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl border border-white/[0.06] bg-[#0D1117]/80 px-3 py-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-pitch-400">
                        Striker
                      </p>
                      <p className="font-semibold text-white truncate">
                        {featured.striker ?? 'TBD'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/[0.06] bg-[#0D1117]/80 px-3 py-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                        Bowler
                      </p>
                      <p className="font-semibold text-white truncate">
                        {featured.currentBowler ?? 'TBD'}
                      </p>
                    </div>
                  </div>
                  <div className="sm:col-span-6 flex items-center sm:justify-end gap-1.5 flex-wrap">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mr-1">
                      This Spell
                    </span>
                    {(featured.lastSixBalls ?? []).slice(-6).map((b) => (
                      <span
                        key={b.seq}
                        className={cn(
                          'inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-full border px-1.5 text-[11px] font-bold tabular-nums',
                          getBallBadgeClass(b)
                        )}
                      >
                        {getBallLabel(b)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Latest Over Recap Strip */}
          {highlights?.latestOverRecap && (
            <div className="rounded-2xl border border-white/[0.08] bg-[#161D27] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                <Badge variant="success" className="shrink-0">
                  Over {highlights.latestOverRecap.over + 1} Recap
                </Badge>
                <span className="font-semibold text-white truncate">
                  {highlights.latestOverRecap.headline}
                </span>
              </div>
              <span className="text-slate-400 tabular-nums shrink-0">
                {highlights.latestOverRecap.runs} runs · {highlights.latestOverRecap.fours}×4 ·{' '}
                {highlights.latestOverRecap.sixes}×6 · {highlights.latestOverRecap.wickets} wkt
              </span>
            </div>
          )}

          {/* Latest Ball-by-Ball Commentary Feed */}
          <Card>
            <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base flex items-center gap-2">
                <Radio className="h-4 w-4 text-pitch-400" aria-hidden="true" />
                Latest Commentary
              </CardTitle>
              <Link
                to={featured?.id === 'demo' ? '/live' : `/matches/${matchId}`}
                className="text-xs font-semibold text-pitch-400 hover:text-pitch-300 inline-flex items-center gap-1"
              >
                Full Ball-by-Ball
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </CardHeader>
            <CardContent className="divide-y divide-white/[0.06] pt-0">
              {recentBalls.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">
                  Waiting for the next live delivery…
                </p>
              ) : (
                recentBalls.map((ball) => (
                  <div key={ball.seq} className="py-3 flex items-start gap-3">
                    <span className="w-10 shrink-0 text-xs font-bold text-slate-400 tabular-nums pt-0.5">
                      {ball.over}.{ball.ball}
                    </span>
                    <span
                      className={cn(
                        'inline-flex h-6 min-w-[1.6rem] shrink-0 items-center justify-center rounded-full border px-1.5 text-[10px] font-black tabular-nums',
                        getBallBadgeClass(ball)
                      )}
                    >
                      {getBallLabel(ball)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm text-slate-100 leading-snug">
                        {ball.commentary}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {ball.bowler} to {ball.batsman}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Key Match Moments (ESPNcricinfo-style stories grid using real match turning points) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Flame className="h-4 w-4 text-amber-300" aria-hidden="true" />
                Key Match Moments
              </h2>
              <Link
                to="/live"
                className="text-xs font-semibold text-pitch-400 hover:text-pitch-300 inline-flex items-center gap-1"
              >
                View Highlights
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            {highlightsQuery.isLoading ? (
              <div className="grid sm:grid-cols-2 gap-3">
                <Skeleton className="h-24 rounded-2xl" />
                <Skeleton className="h-24 rounded-2xl" />
              </div>
            ) : !highlights?.turningPoints.length ? (
              <div className="glass-card rounded-2xl p-6 text-center text-xs text-slate-400">
                Key wickets, sixes, and big overs will appear here as the match unfolds.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {highlights.turningPoints.slice(0, 4).map((tp) => (
                  <Link
                    key={tp.id}
                    to="/live"
                    className="group glass-card rounded-2xl p-4 space-y-2 hover:border-pitch-500/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                          TURNING_POINT_TONE[tp.type] ?? TURNING_POINT_TONE.over_recap
                        )}
                      >
                        {tp.badge}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        Ov {tp.overLabel}
                      </span>
                    </div>
                    <p className="font-display text-sm font-bold text-white group-hover:text-pitch-400 transition-colors line-clamp-1">
                      {tp.title}
                    </p>
                    <p className="text-xs text-slate-400 line-clamp-2">{tp.detail}</p>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT SIDE RAIL */}
        <aside className="lg:col-span-4 space-y-5">
          {/* AI Match Outlook */}
          <Card>
            <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-sky-300" aria-hidden="true" />
                Match Outlook
              </CardTitle>
              <Link
                to="/intelligence"
                className="text-xs font-semibold text-sky-300 hover:text-sky-200 inline-flex items-center gap-1"
              >
                Full Intel
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-3">
              {predictor ? (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-white/[0.06] bg-[#0D1117]/80 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Projected Score
                      </p>
                      <p className="mt-1 font-display text-2xl font-black text-pitch-400 tabular-nums">
                        {predictor.expectedFinalScore.predicted}
                      </p>
                      <p className="text-[10px] text-slate-500 tabular-nums">
                        {predictor.expectedFinalScore.low}–{predictor.expectedFinalScore.high}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/[0.06] bg-[#0D1117]/80 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Next Over Est.
                      </p>
                      <p className="mt-1 font-display text-2xl font-black text-sky-300 tabular-nums">
                        {predictor.nextOverPrediction.expectedRuns}
                      </p>
                      <p className="text-[10px] text-slate-500 tabular-nums">
                        Bucket {predictor.nextOverPrediction.bucket}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0D1117]/80 px-3 py-2 text-xs">
                    <span className="text-slate-400">Batting Momentum</span>
                    <span className="font-bold text-white">
                      {predictor.insights.battingMomentum}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#0D1117]/80 px-3 py-2 text-xs">
                    <span className="text-slate-400">Bowling Pressure</span>
                    <span className="font-bold text-amber-300">
                      {predictor.insights.bowlingPressure}
                    </span>
                  </div>
                </>
              ) : (
                <Skeleton className="h-32 rounded-xl" />
              )}
            </CardContent>
          </Card>

          {/* Top 5 Predictors Table (compact Cricbuzz points-table style) */}
          <Card>
            <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
                Top Predictors
              </CardTitle>
              <Link
                to="/leaderboard"
                className="text-xs font-semibold text-pitch-400 hover:text-pitch-300 inline-flex items-center gap-1"
              >
                All
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </CardHeader>
            <CardContent className="pt-1">
              {topFive.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  No scored predictions yet.
                </p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.06] text-slate-500">
                      <th className="py-2 text-left font-semibold">#</th>
                      <th className="py-2 text-left font-semibold">Fan</th>
                      <th className="py-2 text-right font-semibold">Acc</th>
                      <th className="py-2 text-right font-semibold">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {topFive.map((e, i) => (
                      <tr key={e.userId}>
                        <td
                          className={cn(
                            'py-2.5 font-display font-black tabular-nums',
                            i === 0
                              ? 'text-amber-300'
                              : i === 1
                                ? 'text-slate-300'
                                : i === 2
                                  ? 'text-orange-400'
                                  : 'text-slate-500'
                          )}
                        >
                          {e.rank}
                        </td>
                        <td className="py-2.5 font-semibold text-white truncate max-w-[130px]">
                          {e.username}
                        </td>
                        <td className="py-2.5 text-right text-slate-400 tabular-nums">
                          {e.accuracy.toFixed(0)}%
                        </td>
                        <td className="py-2.5 text-right font-display font-extrabold text-pitch-400 tabular-nums">
                          {e.totalPoints}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>

          {/* Compact Quick Access Tiles */}
          <Card>
            <CardHeader className="pb-2 flex-row items-center justify-between space-y-0">
              <CardTitle className="text-sm font-bold text-slate-200">
                Explore
              </CardTitle>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 tabular-nums">
                <Users className="h-3.5 w-3.5 text-pitch-400" aria-hidden="true" />
                {fanZoneQuery.data?.activeFans ?? 0} live
              </span>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2.5">
              <Link
                to="/intelligence"
                className="rounded-xl border border-white/[0.07] bg-[#0D1117]/80 p-3 hover:border-sky-400/50 transition-colors"
              >
                <BrainCircuit className="h-4 w-4 text-sky-300 mb-1.5" aria-hidden="true" />
                <p className="text-xs font-bold text-white">AI Intel</p>
              </Link>
              <Link
                to="/analytics"
                className="rounded-xl border border-white/[0.07] bg-[#0D1117]/80 p-3 hover:border-indigo-400/50 transition-colors"
              >
                <BarChart3 className="h-4 w-4 text-indigo-300 mb-1.5" aria-hidden="true" />
                <p className="text-xs font-bold text-white">Players</p>
              </Link>
              <Link
                to="/fan-zone"
                className="rounded-xl border border-white/[0.07] bg-[#0D1117]/80 p-3 hover:border-rose-400/50 transition-colors"
              >
                <MessageSquare className="h-4 w-4 text-rose-400 mb-1.5" aria-hidden="true" />
                <p className="text-xs font-bold text-white">Fan Zone</p>
              </Link>
              <Link
                to="/ask"
                className="rounded-xl border border-white/[0.07] bg-[#0D1117]/80 p-3 hover:border-pitch-400/50 transition-colors"
              >
                <Bot className="h-4 w-4 text-pitch-400 mb-1.5" aria-hidden="true" />
                <p className="text-xs font-bold text-white">Ask AI</p>
              </Link>
              {user?.role === 'ADMIN' && (
                <Link
                  to="/admin"
                  className="col-span-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 flex items-center justify-between hover:border-red-400/60 transition-colors"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-red-200">
                    <ShieldCheck className="h-4 w-4 text-red-400" aria-hidden="true" />
                    Admin Control Room
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-red-300" aria-hidden="true" />
                </Link>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
