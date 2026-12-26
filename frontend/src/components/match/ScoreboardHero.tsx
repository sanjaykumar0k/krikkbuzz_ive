import {
  Activity,
  Flame,
  RefreshCw,
  TrendingUp,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { Ball, Match } from '@/lib/types';
import type { ConnectionState } from '@/hooks/useMatchSocket';
import {
  cn,
  formatOvers,
  getBallBadgeClass,
  getBallLabel,
  getTeamMeta,
} from '@/lib/utils';

interface ScoreboardHeroProps {
  match: Match;
  recentBalls: Ball[];
  connectionState: ConnectionState;
  lastSeq: number;
  replayedCount: number;
}

export function ScoreboardHero({
  match,
  recentBalls,
  connectionState,
  lastSeq,
  replayedCount,
}: ScoreboardHeroProps) {
  const battingMeta = getTeamMeta(match.battingTeam);
  const bowlingMeta = getTeamMeta(match.bowlingTeam);

  const inningsBalls = recentBalls.filter((b) => b.innings === match.currentInnings);
  const lastBall = inningsBalls[inningsBalls.length - 1] ?? null;
  const lastSix = inningsBalls.slice(-6);

  const runsNeeded =
    match.targetScore !== null
      ? Math.max(0, match.targetScore - match.currentScore)
      : null;
  const totalBalls = Math.max(1, match.totalOvers * 6);
  const ballsRemaining = Math.max(0, totalBalls - match.legalBalls);
  const progressPct = Math.min(100, Math.round((match.legalBalls / totalBalls) * 100));
  const currentOverNum = Math.floor(match.legalBalls / 6);
  const matchPhase =
    currentOverNum < 6
      ? 'Powerplay'
      : currentOverNum >= Math.max(6, match.totalOvers - 5)
        ? 'Death Overs'
        : 'Middle Overs';

  const projectedScore =
    match.currentInnings === 1 && match.legalBalls > 0
      ? Math.round((match.currentScore / match.legalBalls) * totalBalls)
      : null;

  const lastWicketIdx = (() => {
    for (let i = inningsBalls.length - 1; i >= 0; i -= 1) {
      if (inningsBalls[i].isWicket) return i;
    }
    return -1;
  })();
  const partnershipSlice = inningsBalls.slice(lastWicketIdx + 1);
  const partnershipRuns = partnershipSlice.reduce((sum, b) => sum + b.runs + b.extras, 0);
  const partnershipLegalBalls = partnershipSlice.filter((b) => b.isLegal).length;

  const getBatterLine = (name: string | null) => {
    if (!name) return { runs: 0, balls: 0, fours: 0, sixes: 0, sr: 0 };
    const line = inningsBalls.reduce(
      (acc, b) => {
        if (b.batsman !== name) return acc;
        if (b.extraType === 'NONE' || b.extraType === 'NO_BALL') acc.runs += b.runs;
        if (b.isLegal && b.extraType !== 'BYE' && b.extraType !== 'LEG_BYE') acc.balls += 1;
        if (b.runs === 4 && b.extraType === 'NONE') acc.fours += 1;
        if (b.runs === 6 && b.extraType === 'NONE') acc.sixes += 1;
        return acc;
      },
      { runs: 0, balls: 0, fours: 0, sixes: 0 }
    );
    return {
      ...line,
      sr: line.balls > 0 ? Number(((line.runs / line.balls) * 100).toFixed(1)) : 0,
    };
  };

  const getBowlerLine = (name: string | null) => {
    if (!name) return { runs: 0, wickets: 0, balls: 0, econ: 0 };
    const line = inningsBalls.reduce(
      (acc, b) => {
        if (b.bowler !== name) return acc;
        if (b.extraType !== 'BYE' && b.extraType !== 'LEG_BYE') {
          acc.runs += b.runs + b.extras;
        }
        if (b.isLegal) acc.balls += 1;
        if (b.isWicket) acc.wickets += 1;
        return acc;
      },
      { runs: 0, wickets: 0, balls: 0 }
    );
    return {
      ...line,
      econ: line.balls > 0 ? Number(((line.runs * 6) / line.balls).toFixed(2)) : 0,
    };
  };

  const strikerStats = getBatterLine(match.striker);
  const nonStrikerStats = getBatterLine(match.nonStriker);
  const bowlerStats = getBowlerLine(match.currentBowler);

  const momentHighlight =
    lastBall?.isWicket
      ? { label: 'WICKET!', tone: 'border-rose-500/40 bg-rose-500/15 text-rose-200', glow: 'bg-rose-500/15' }
      : lastBall?.runs === 6 && lastBall.extraType === 'NONE'
        ? { label: 'SIX!', tone: 'border-amber-400/40 bg-amber-400/15 text-amber-200', glow: 'bg-amber-400/15' }
        : lastBall?.runs === 4 && lastBall.extraType === 'NONE'
          ? { label: 'FOUR!', tone: 'border-pitch-500/40 bg-pitch-500/15 text-pitch-300', glow: 'bg-pitch-500/15' }
          : null;

  const connLabel: Record<ConnectionState, { text: string; className: string; icon: typeof Wifi }> = {
    live: { text: `Live · #${lastSeq}`, className: 'text-pitch-400', icon: Wifi },
    syncing: { text: 'Syncing replay…', className: 'text-sky-300', icon: RefreshCw },
    reconnecting: { text: 'Reconnecting…', className: 'text-amber-300', icon: RefreshCw },
    connecting: { text: 'Connecting…', className: 'text-slate-400', icon: RefreshCw },
    disconnected: { text: 'Offline', className: 'text-rose-400', icon: WifiOff },
  };
  const conn = connLabel[connectionState];
  const ConnIcon = conn.icon;

  return (
    <section
      className={cn(
        'glass-card relative overflow-hidden rounded-3xl p-5 sm:p-7 border transition-colors duration-500',
        lastBall?.isWicket
          ? 'border-rose-500/35'
          : lastBall?.runs === 6 && lastBall.extraType === 'NONE'
            ? 'border-amber-400/35'
            : 'border-white/[0.09]'
      )}
    >
      {/* Broadcast ambient glow */}
      <div
        className={cn(
          'pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full blur-3xl transition-colors duration-500',
          momentHighlight ? momentHighlight.glow : 'bg-pitch-500/12'
        )}
      />
      <div className="pointer-events-none absolute -left-24 -bottom-24 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />

      <div className="relative space-y-4">
        {/* Top Broadcast Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {match.status === 'LIVE' ? (
              <Badge variant="live" className="px-2.5 py-0.5">
                <span className="h-2 w-2 rounded-full bg-rose-400 animate-pulse-live" />
                Live
              </Badge>
            ) : (
              <Badge variant={match.status === 'PAUSED' ? 'warning' : 'muted'}>
                {match.status.replace('_', ' ')}
              </Badge>
            )}
            <Badge variant="info">Inn {match.currentInnings}</Badge>
            <Badge
              variant={
                matchPhase === 'Death Overs'
                  ? 'danger'
                  : matchPhase === 'Powerplay'
                    ? 'warning'
                    : 'muted'
              }
            >
              <Flame className="h-3 w-3" aria-hidden="true" />
              {matchPhase}
            </Badge>
            <span className="text-xs font-medium text-slate-400 hidden sm:inline">
              {match.name}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {momentHighlight && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide animate-slide-in',
                  momentHighlight.tone
                )}
              >
                <Zap className="h-3 w-3" aria-hidden="true" />
                {momentHighlight.label}
              </span>
            )}
            <div className="flex items-center gap-1.5 rounded-full border border-navy-700 bg-navy-950/85 px-3 py-1 text-[11px] font-semibold">
              <ConnIcon
                className={cn(
                  'h-3.5 w-3.5',
                  conn.className,
                  (connectionState === 'syncing' || connectionState === 'reconnecting') &&
                    'animate-spin'
                )}
              />
              <span className={conn.className}>{conn.text}</span>
              {replayedCount > 0 && connectionState === 'live' && (
                <span className="text-slate-500">({replayedCount} synced)</span>
              )}
            </div>
          </div>
        </div>

        {/* Main Score Row */}
        <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
          <div
            className="lg:col-span-7 flex flex-col gap-4"
            aria-live="polite"
            aria-atomic="true"
          >
            {/* Team matchup crests */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center -space-x-2.5 shrink-0">
                <div
                  className={cn(
                    'relative z-10 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-extrabold text-navy-950 shadow-xl ring-2 ring-navy-950',
                    battingMeta.accent
                  )}
                >
                  {battingMeta.short}
                </div>
                <div
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-[11px] font-extrabold text-navy-950 opacity-85 ring-2 ring-navy-950',
                    bowlingMeta.accent
                  )}
                >
                  {bowlingMeta.short}
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex items-baseline gap-3 flex-wrap">
                  <span className="font-display text-5xl sm:text-6xl font-extrabold tracking-tight text-white tabular-nums leading-none">
                    {match.currentScore}/{match.wickets}
                  </span>
                  <span className="text-lg sm:text-xl font-bold text-slate-300 tabular-nums">
                    ({match.overs} / {match.totalOvers} ov)
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-slate-300">
                  <strong className="text-white">{match.battingTeam}</strong>{' '}
                  <span className="text-slate-500">vs</span>{' '}
                  <span className="text-slate-200 font-medium">{match.bowlingTeam}</span>
                </p>
              </div>
            </div>

            {/* Innings progress bar */}
            <div className="space-y-1.5 max-w-md">
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-navy-800/90"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Innings progress: ${progressPct}% of overs bowled`}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-pitch-500 via-emerald-400 to-cyan-400 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                <span>{match.legalBalls} legal balls bowled</span>
                <span>{ballsRemaining} left</span>
              </div>
            </div>

            {/* Equation / Projected score pill */}
            {match.targetScore !== null && runsNeeded !== null ? (
              <div className="inline-flex w-fit flex-wrap items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3.5 py-2 text-xs font-semibold text-amber-200">
                <span>Target {match.targetScore}</span>
                <span className="text-amber-400/50">•</span>
                <span>
                  Need <strong className="text-white tabular-nums">{runsNeeded}</strong> runs in{' '}
                  <strong className="text-white tabular-nums">{ballsRemaining}</strong> balls
                </span>
              </div>
            ) : projectedScore !== null ? (
              <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-pitch-500/30 bg-pitch-500/10 px-3.5 py-2 text-xs font-semibold text-pitch-300">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Projected ({match.totalOvers} ov):{' '}
                  <strong className="text-white tabular-nums">{projectedScore}</strong> runs
                </span>
              </div>
            ) : null}
          </div>

          {/* Right KPI Matrix */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/[0.07] bg-navy-950/65 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                Current RR
              </p>
              <p className="mt-1 font-display text-3xl font-extrabold text-pitch-400 tabular-nums">
                {match.runRate.toFixed(2)}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-navy-950/65 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                {match.requiredRunRate !== null ? 'Required RR' : 'Projected'}
              </p>
              <p className="mt-1 font-display text-3xl font-extrabold text-white tabular-nums">
                {match.requiredRunRate !== null
                  ? match.requiredRunRate.toFixed(2)
                  : projectedScore ?? '—'}
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-navy-950/65 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 flex items-center gap-1">
                <Users className="h-3 w-3" aria-hidden="true" /> Partnership
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                {partnershipRuns}{' '}
                <span className="text-xs font-medium text-slate-400">
                  ({partnershipLegalBalls}b)
                </span>
              </p>
            </div>
            <div className="rounded-2xl border border-white/[0.07] bg-navy-950/65 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 flex items-center gap-1">
                <Activity className="h-3 w-3" aria-hidden="true" /> 1st Innings
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                {match.firstInningsScore !== null
                  ? `${match.firstInningsScore}/${match.firstInningsWickets ?? 0}`
                  : 'In Play'}
              </p>
            </div>
          </div>
        </div>

        {/* Crease & Last 6 Balls Strip */}
        <div className="grid gap-4 border-t border-white/[0.07] pt-5 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 grid sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-2xl bg-navy-950/70 border border-pitch-500/25 px-3.5 py-3">
              <p className="text-[10px] uppercase tracking-wider text-pitch-400 font-bold flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-pitch-400" />
                Striker *
              </p>
              <p className="mt-1 font-display text-sm font-bold text-white truncate">
                {match.striker ?? 'TBD'}
              </p>
              <p className="text-slate-300 tabular-nums mt-0.5 font-semibold">
                {strikerStats.runs}{' '}
                <span className="text-slate-500 font-normal">({strikerStats.balls})</span>
                <span className="ml-2 text-[10px] text-slate-400">
                  SR {strikerStats.sr}
                </span>
              </p>
            </div>

            <div className="rounded-2xl bg-navy-950/60 border border-white/[0.06] px-3.5 py-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Non-Striker
              </p>
              <p className="mt-1 font-display text-sm font-bold text-slate-200 truncate">
                {match.nonStriker ?? 'TBD'}
              </p>
              <p className="text-slate-300 tabular-nums mt-0.5 font-semibold">
                {nonStrikerStats.runs}{' '}
                <span className="text-slate-500 font-normal">({nonStrikerStats.balls})</span>
                <span className="ml-2 text-[10px] text-slate-400">
                  SR {nonStrikerStats.sr}
                </span>
              </p>
            </div>

            <div className="rounded-2xl bg-navy-950/60 border border-amber-400/20 px-3.5 py-3">
              <p className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
                Bowler
              </p>
              <p className="mt-1 font-display text-sm font-bold text-slate-200 truncate">
                {match.currentBowler ?? 'TBD'}
              </p>
              <p className="text-slate-300 tabular-nums mt-0.5 font-semibold">
                {bowlerStats.wickets}-{bowlerStats.runs}{' '}
                <span className="text-slate-500 font-normal">
                  ({formatOvers(bowlerStats.balls)})
                </span>
                <span className="ml-2 text-[10px] text-slate-400">
                  Eco {bowlerStats.econ}
                </span>
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col lg:items-end justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
              Recent Deliveries
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {lastSix.length === 0 ? (
                <span className="text-xs text-slate-500">Waiting for first ball…</span>
              ) : (
                lastSix.map((ball, idx) => (
                  <span
                    key={ball.seq}
                    title={`${ball.over}.${ball.ball}: ${ball.commentary}`}
                    className={cn(
                      'inline-flex h-9 min-w-[2.25rem] items-center justify-center rounded-full border px-2 text-xs font-extrabold tabular-nums transition-all hover:scale-105',
                      getBallBadgeClass(ball),
                      idx === lastSix.length - 1 && 'ring-2 ring-white/30 shadow-lg'
                    )}
                  >
                    {getBallLabel(ball)}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
