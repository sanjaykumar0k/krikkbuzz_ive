import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertCircle,
  Bell,
  BellOff,
  ClipboardList,
  Eye,
  Flame,
  Radio,
  RefreshCw,
  Share2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { MilestoneBanner } from '@/components/match/MilestoneBanner';
import { MomentCardModal } from '@/components/match/MomentCardModal';
import { BallFeed } from '@/components/match/BallFeed';
import { MatchScorecardStrip } from '@/components/match/MatchScorecardStrip';
import { MatchChartsPanel } from '@/components/match/MatchChartsPanel';
import { MatchHighlightsPanel } from '@/components/match/MatchHighlightsPanel';
import { LiveMatchPulseRail } from '@/components/match/LiveMatchPulseRail';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useWicketNotifications } from '@/hooks/useWicketNotifications';
import { useAuthStore } from '@/store/authStore';
import { useExperienceStore } from '@/store/experienceStore';
import type {
  Ball,
  BallBroadcastPayload,
  InningsSummaryData,
  Match,
  WinProbabilityReport,
} from '@/lib/types';
import { cn, getBallBadgeClass, getBallLabel } from '@/lib/utils';

type MainTab = 'commentary' | 'scorecard' | 'charts' | 'highlights';

function getCachedMatch(matchId: string): Match | null {
  try {
    const raw = localStorage.getItem(`krikbuzz-match-cache-${matchId}`);
    return raw ? (JSON.parse(raw) as Match) : null;
  } catch {
    return null;
  }
}

function saveCachedMatch(match: Match): void {
  try {
    localStorage.setItem(`krikbuzz-match-cache-${match.id}`, JSON.stringify(match));
  } catch {
    // Ignore storage quota errors.
  }
}

export function LiveMatchPage() {
  const { id } = useParams();
  const matchId = id || 'demo';
  const queryClient = useQueryClient();

  const [balls, setBalls] = useState<Ball[]>([]);
  const [summaries, setSummaries] = useState<InningsSummaryData[]>([]);
  const [mainTab, setMainTab] = useState<MainTab>('commentary');
  const [shareOpen, setShareOpen] = useState(false);
  const [celebration, setCelebration] = useState<{ label: string; sub: string; tone: 'six' | 'wicket' } | null>(null);

  const { user } = useAuthStore();
  const { viewMode, setViewMode } = useExperienceStore();
  const wicketAlerts = useWicketNotifications();

  const matchQuery = useQuery({
    queryKey: ['match', matchId],
    queryFn: () => api.getMatch(matchId),
    refetchInterval: 10000,
  });

  const ballsQuery = useQuery({
    queryKey: ['balls', matchId],
    queryFn: () => api.getBalls(matchId, 0),
  });

  const summariesQuery = useQuery({
    queryKey: ['summaries', matchId],
    queryFn: () => api.getSummaries(matchId),
  });

  const winProbQuery = useQuery({
    queryKey: ['win-probability', matchId],
    queryFn: () => api.getWinProbability(matchId),
    refetchInterval: 8000,
  });

  const allMatchesQuery = useQuery({
    queryKey: ['matches-list'],
    queryFn: () => api.getMatches(),
    refetchInterval: 20000,
  });

  useEffect(() => {
    if (matchQuery.data?.match) saveCachedMatch(matchQuery.data.match);
  }, [matchQuery.data?.match]);

  useEffect(() => {
    if (ballsQuery.data?.balls) {
      setBalls((prev) => {
        const map = new Map<number, Ball>();
        for (const b of ballsQuery.data.balls) map.set(b.seq, b);
        for (const b of prev) map.set(b.seq, b);
        return Array.from(map.values()).sort((a, b) => a.seq - b.seq);
      });
    }
  }, [ballsQuery.data?.balls]);

  useEffect(() => {
    if (summariesQuery.data?.summaries) setSummaries(summariesQuery.data.summaries);
  }, [summariesQuery.data?.summaries]);

  const handleIncomingBall = useCallback(
    (payload: BallBroadcastPayload) => {
      setBalls((prev) => {
        if (prev.some((b) => b.seq === payload.seq)) return prev;
        return [...prev, payload].sort((a, b) => a.seq - b.seq);
      });
      wicketAlerts.notifyWicket(payload);
      if (payload.isWicket) {
        setCelebration({
          label: 'WICKET!',
          sub: `${payload.batsman} (${payload.wicketType ?? 'out'}) b ${payload.bowler}`,
          tone: 'wicket',
        });
        window.setTimeout(() => setCelebration(null), 2400);
      } else if (payload.runs === 6 && payload.extraType === 'NONE') {
        setCelebration({
          label: 'MASSIVE SIX!',
          sub: `${payload.batsman} launches ${payload.bowler} into the stands!`,
          tone: 'six',
        });
        window.setTimeout(() => setCelebration(null), 2200);
      }
      queryClient.setQueryData(
        ['match', matchId],
        (prev: { match: Record<string, unknown> } | undefined) => {
          if (!prev) return prev;
          return {
            match: {
              ...prev.match,
              currentInnings: payload.innings,
              currentScore: payload.score,
              wickets: payload.wickets,
              overs: payload.overs,
              runRate: payload.runRate,
              battingTeam: payload.battingTeam,
              bowlingTeam: payload.bowlingTeam,
              targetScore: payload.targetScore,
              status: payload.status,
              lastSeq: payload.seq,
            },
          };
        }
      );
      void queryClient.invalidateQueries({ queryKey: ['match', matchId] });
    },
    [matchId, queryClient, wicketAlerts]
  );

  const handleLeaderboardUpdate = useCallback(
    (leaderboard: unknown) => {
      queryClient.setQueryData(['leaderboard', matchId], { leaderboard });
    },
    [matchId, queryClient]
  );

  const handleCommentaryUpdate = useCallback((data: { seq: number; commentary: string }) => {
    setBalls((prev) =>
      prev.map((b) => (b.seq === data.seq ? { ...b, commentary: data.commentary } : b))
    );
  }, []);

  const handleInningsSummary = useCallback((summary: InningsSummaryData) => {
    setSummaries((prev) => {
      const filtered = prev.filter((s) => s.innings !== summary.innings);
      return [...filtered, summary].sort((a, b) => a.innings - b.innings);
    });
  }, []);

  const handleMatchReset = useCallback(() => {
    setBalls([]);
    setSummaries([]);
    void queryClient.invalidateQueries({ queryKey: ['match', matchId] });
    void queryClient.invalidateQueries({ queryKey: ['balls', matchId] });
    void queryClient.invalidateQueries({ queryKey: ['summaries', matchId] });
    void queryClient.invalidateQueries({ queryKey: ['leaderboard', matchId] });
  }, [matchId, queryClient]);

  const handleWinProbUpdate = useCallback(
    (report: WinProbabilityReport) => {
      queryClient.setQueryData(['win-probability', matchId], report);
    },
    [matchId, queryClient]
  );

  const { connectionState, lastSeq } = useMatchSocket({
    matchId,
    initialSince: 0,
    onBall: handleIncomingBall,
    onCommentaryUpdate: handleCommentaryUpdate,
    onLeaderboardUpdate: handleLeaderboardUpdate,
    onInningsSummary: handleInningsSummary,
    onWinProbability: handleWinProbUpdate,
    onAchievementUnlocked: (event) => {
      if (user && event.userId === user.id) {
        toast.success(
          `Badge unlocked: ${event.achievement.icon} ${event.achievement.name} (+${event.achievement.xpReward} XP)`
        );
      }
    },
    onMatchStatus: () => {
      void queryClient.invalidateQueries({ queryKey: ['match', matchId] });
    },
    onMatchReset: handleMatchReset,
  });

  const match = matchQuery.data?.match ?? getCachedMatch(matchId);

  if (matchQuery.isLoading && !match) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 space-y-4">
        <Skeleton className="h-36 w-full rounded-3xl" />
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-[520px] lg:col-span-8 rounded-2xl" />
          <Skeleton className="h-[520px] lg:col-span-4 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!match) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="font-display text-2xl font-bold text-white">Failed to Load Live Match</h2>
        <p className="text-sm text-slate-400">
          Could not connect to the match API. Check that the backend server is running and try again.
        </p>
        <Button onClick={() => void matchQuery.refetch()}>Retry</Button>
      </div>
    );
  }

  const maxBalls = match.totalOvers * 6;
  const ballsRemaining = Math.max(0, maxBalls - match.legalBalls);
  const progressPct = Math.min(100, Math.round((match.legalBalls / Math.max(1, maxBalls)) * 100));
  const runsNeeded =
    match.targetScore !== null ? Math.max(0, match.targetScore - match.currentScore) : null;
  const recentSix = balls.filter((b) => b.innings === match.currentInnings).slice(-6);
  const latestBall = balls[balls.length - 1] ?? null;

  const availableMatches = allMatchesQuery.data?.matches ?? [];

  return (
    <div className="relative mx-auto max-w-[1440px] px-4 py-4 sm:px-6 space-y-4">
      {/* Non-blocking SIX / WICKET Celebration Flash */}
      {celebration && (
        <div
          role="status"
          aria-live="assertive"
          className={cn(
            'pointer-events-none fixed top-6 left-1/2 -translate-x-1/2 z-[80] rounded-2xl border px-6 py-3 shadow-2xl animate-slide-in backdrop-blur-xl text-center',
            celebration.tone === 'wicket'
              ? 'border-rose-400/80 bg-rose-950/90 text-rose-100 shadow-rose-500/40'
              : 'border-[#FFC947]/80 bg-[#231A05]/95 text-[#FFE082] shadow-[#FFAA00]/40'
          )}
        >
          <p className="font-display text-xl font-black tracking-wider">{celebration.label}</p>
          <p className="text-xs font-semibold opacity-90">{celebration.sub}</p>
        </div>
      )}

      {/* Multi-Match Switcher Ribbon */}
      {availableMatches.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1" role="navigation" aria-label="Switch live match">
          {availableMatches.map((m) => (
            <Link
              key={m.id}
              to={m.id === 'demo' ? '/live' : `/matches/${m.id}`}
              className={cn(
                'shrink-0 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors',
                m.id === matchId
                  ? 'border-pitch-400 bg-pitch-500/20 text-pitch-300'
                  : 'border-slate-400/25 bg-navy-900/90 text-slate-300 hover:border-pitch-400/50 hover:text-white'
              )}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', m.status === 'LIVE' ? 'bg-brand-blue animate-pulse-live' : 'bg-slate-400')} />
              <span>{m.teamA} vs {m.teamB}</span>
              <span className="tabular-nums text-[11px] opacity-80">
                {m.currentScore}/{m.wickets} ({m.overs})
              </span>
            </Link>
          ))}
        </div>
      )}

      {/* Studio Broadcast Score Ribbon */}
      <section
        aria-label="Live Match Scoreboard"
        className="relative overflow-hidden rounded-3xl border border-[#FFC947]/30 bg-gradient-to-r from-[#231B45] via-[#17132C] to-[#26162A] p-4 sm:p-5 shadow-2xl shadow-black/50"
      >
        {/* Subtle Gold + Coral spotlight */}
        <div className="pointer-events-none absolute -top-20 left-1/4 h-44 w-72 rounded-full bg-[#FFAA00]/18 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 right-10 h-44 w-64 rounded-full bg-[#FF6B4A]/18 blur-3xl" />

        <div className="relative space-y-3.5">
          {/* Top ribbon bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={match.status === 'LIVE' ? 'live' : 'warning'}>
                <span className="h-1.5 w-1.5 rounded-full bg-[#FF6B4A] animate-pulse-live" />
                {match.status === 'LIVE' ? 'LIVE BROADCAST' : match.status.replace('_', ' ')}
              </Badge>
              <Badge variant="info">Inn {match.currentInnings}</Badge>
              <h1 className="text-xs sm:text-sm font-bold text-white">{match.name}</h1>
              <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-navy-950/70 border border-slate-400/20 px-2.5 py-0.5 text-[10px] font-semibold text-slate-300 tabular-nums">
                {connectionState === 'live' ? (
                  <Wifi className="h-3 w-3 text-pitch-400" />
                ) : connectionState === 'disconnected' ? (
                  <WifiOff className="h-3 w-3 text-rose-400" />
                ) : (
                  <RefreshCw className="h-3 w-3 text-amber-300 animate-spin" />
                )}
                {connectionState === 'live' ? `LIVE #${lastSeq}` : connectionState}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant={viewMode === 'simple' ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setViewMode(viewMode === 'simple' ? 'pro' : 'simple')}
                aria-pressed={viewMode === 'simple'}
              >
                <Eye className="h-3.5 w-3.5 text-pitch-400" />
                {viewMode === 'simple' ? 'Pro' : 'Simple'}
              </Button>
              <Button variant="outline" size="sm" onClick={() => setShareOpen(true)}>
                <Share2 className="h-3.5 w-3.5" />
                Share
              </Button>
              <Button
                variant={wicketAlerts.enabled ? 'primary' : 'outline'}
                size="sm"
                onClick={() => void wicketAlerts.toggle()}
                aria-pressed={wicketAlerts.enabled}
              >
                {wicketAlerts.enabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                {wicketAlerts.enabled ? 'Alerts On' : 'Alerts Off'}
              </Button>
            </div>
          </div>

          {/* Main 3-Zone Score Strip */}
          <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
            {/* Zone 1: Primary Score */}
            <div className="lg:col-span-5 flex items-center gap-4">
              <div className="flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFC947] to-[#FF6B4A] h-14 w-14 text-[#170E02] font-black text-sm shadow-lg shrink-0">
                {match.battingTeam.slice(0, 3).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <span className="font-display text-4xl sm:text-5xl font-black text-white tabular-nums leading-none">
                    {match.currentScore}/{match.wickets}
                  </span>
                  <span className="text-base sm:text-lg font-bold text-pitch-300 tabular-nums">
                    {match.overs} <span className="text-xs text-slate-400">/ {match.totalOvers} ov</span>
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 truncate">
                  {runsNeeded !== null && match.targetScore !== null ? (
                    <>
                      Target <strong className="text-white">{match.targetScore}</strong> · Need{' '}
                      <strong className="text-pitch-300 tabular-nums">{runsNeeded}</strong> in{' '}
                      <strong className="text-white tabular-nums">{ballsRemaining}b</strong>
                    </>
                  ) : (
                    <>
                      <strong className="text-white">{match.battingTeam}</strong> vs {match.bowlingTeam} ·{' '}
                      {ballsRemaining} balls left
                    </>
                  )}
                </p>
                {/* Thin progress track */}
                <div className="mt-2 h-1.5 w-full max-w-[260px] rounded-full bg-navy-950/90 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#FFC947] via-[#FF8A00] to-[#FF6B4A] transition-all duration-500"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Zone 2: Last 6 Deliveries */}
            <div className="lg:col-span-4 lg:border-x lg:border-white/[0.08] lg:px-5 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Recent Deliveries
              </p>
              <div className="flex items-center gap-1.5 flex-wrap">
                {recentSix.length === 0 ? (
                  <span className="text-xs text-slate-400">Waiting for first ball…</span>
                ) : (
                  recentSix.map((b) => (
                    <span
                      key={b.seq}
                      className={cn(
                        'inline-flex h-8 min-w-[2rem] items-center justify-center rounded-full border px-2 text-xs font-extrabold tabular-nums',
                        getBallBadgeClass(b)
                      )}
                      title={`${b.over}.${b.ball}: ${b.commentary}`}
                    >
                      {getBallLabel(b)}
                    </span>
                  ))
                )}
              </div>
              {latestBall && (
                <p className="text-[11px] text-slate-300 truncate">
                  <strong className="text-pitch-300 tabular-nums">
                    {latestBall.over}.{latestBall.ball}:
                  </strong>{' '}
                  {latestBall.commentary}
                </p>
              )}
            </div>

            {/* Zone 3: Rates Strip */}
            <div className="lg:col-span-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-navy-950/75 border border-white/[0.08] p-2.5">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">CRR</p>
                <p className="text-lg font-black text-pitch-400 tabular-nums mt-0.5">
                  {match.runRate.toFixed(2)}
                </p>
              </div>
              <div className="rounded-xl bg-navy-950/75 border border-white/[0.08] p-2.5">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">RRR</p>
                <p className="text-lg font-black text-brand-blue tabular-nums mt-0.5">
                  {match.requiredRunRate !== null ? match.requiredRunRate.toFixed(2) : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-navy-950/75 border border-white/[0.08] p-2.5">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Target</p>
                <p className="text-lg font-black text-brand-purple tabular-nums mt-0.5">
                  {match.targetScore ?? '—'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <MilestoneBanner balls={balls} currentInnings={match.currentInnings} />

      {viewMode === 'simple' ? (
        <div className="glass-card rounded-3xl p-8 text-center space-y-4">
          <p className="text-xs font-bold uppercase tracking-widest text-pitch-400">
            Simple Radio View · Latest Delivery
          </p>
          {latestBall ? (
            <>
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-snug">
                {latestBall.over}.{latestBall.ball} — {latestBall.commentary}
              </p>
              <p className="text-sm text-slate-400">
                {latestBall.bowler} to {latestBall.batsman}
              </p>
            </>
          ) : (
            <p className="text-base text-slate-300">Waiting for the next live delivery…</p>
          )}
          <Button variant="secondary" onClick={() => setViewMode('pro')}>
            Switch to Broadcast Desk View
          </Button>
        </div>
      ) : (
        /* 2-Column Equal-Height Broadcast Studio Desk */
        <div className="grid gap-4 lg:grid-cols-12 lg:items-stretch">
          {/* Left Main Stage: Commentary / Scorecard / Charts */}
          <div className="lg:col-span-8 flex flex-col gap-3 lg:h-[680px]">
            <div
              role="tablist"
              aria-label="Live match view"
              className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-2xl border border-slate-400/20 bg-navy-900/95 p-1.5 shrink-0"
            >
              {(
                [
                  { id: 'commentary', label: 'Ball-by-Ball', icon: Radio },
                  { id: 'scorecard', label: 'Full Scorecard', icon: ClipboardList },
                  { id: 'charts', label: 'Run Charts', icon: Activity },
                  { id: 'highlights', label: 'Highlights', icon: Flame },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={mainTab === tab.id}
                  onClick={() => setMainTab(tab.id)}
                  className={cn(
                    'inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pitch-500',
                    mainTab === tab.id
                      ? 'bg-gradient-to-r from-[#FFC947] to-[#FF7A3D] text-[#170E02] shadow-md'
                      : 'text-slate-300 hover:text-white hover:bg-navy-800'
                  )}
                >
                  <tab.icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto rounded-2xl">
              {mainTab === 'commentary' && (
                <BallFeed
                  balls={balls}
                  isLoading={ballsQuery.isLoading && balls.length === 0}
                  fillHeight
                />
              )}
              {mainTab === 'scorecard' && <MatchScorecardStrip match={match} balls={balls} />}
              {mainTab === 'charts' && <MatchChartsPanel match={match} balls={balls} />}
              {mainTab === 'highlights' && <MatchHighlightsPanel matchId={matchId} fillHeight />}
            </div>
          </div>

          {/* Right Live Pulse Rail (matched exact height with left stage) */}
          <div className="lg:col-span-4 flex flex-col lg:h-[680px]">
            <LiveMatchPulseRail
              match={match}
              balls={balls}
              winProb={winProbQuery.data}
              summaries={summaries}
            />
          </div>
        </div>
      )}

      <MomentCardModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        match={match}
        ball={latestBall}
      />
    </div>
  );
}
