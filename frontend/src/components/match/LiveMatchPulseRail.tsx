import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BrainCircuit,
  Crosshair,
  Flame,
  Sparkles,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { Ball, InningsSummaryData, Match, WinProbabilityReport } from '@/lib/types';

function computeActiveStats(balls: Ball[], match: Match) {
  const innBalls = balls.filter((b) => b.innings === match.currentInnings);

  let lastWicketIdx = -1;
  const batMap = new Map<string, { runs: number; balls: number; fours: number; sixes: number }>();
  const bowlMap = new Map<string, { runs: number; legalBalls: number; wickets: number }>();

  for (let i = 0; i < innBalls.length; i += 1) {
    const b = innBalls[i];
    if (b.isWicket) lastWicketIdx = i;

    const bat = batMap.get(b.batsman) ?? { runs: 0, balls: 0, fours: 0, sixes: 0 };
    if (b.extraType === 'NONE' || b.extraType === 'NO_BALL') bat.runs += b.runs;
    if (b.isLegal && b.extraType !== 'BYE' && b.extraType !== 'LEG_BYE') bat.balls += 1;
    if (b.runs === 4 && b.extraType === 'NONE') bat.fours += 1;
    if (b.runs === 6 && b.extraType === 'NONE') bat.sixes += 1;
    batMap.set(b.batsman, bat);

    const bowl = bowlMap.get(b.bowler) ?? { runs: 0, legalBalls: 0, wickets: 0 };
    if (b.extraType !== 'BYE' && b.extraType !== 'LEG_BYE') bowl.runs += b.runs + b.extras;
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.isWicket) bowl.wickets += 1;
    bowlMap.set(b.bowler, bowl);
  }

  const pSlice = innBalls.slice(lastWicketIdx + 1);
  const partnershipRuns = pSlice.reduce((s, b) => s + b.runs + b.extras, 0);
  const partnershipBalls = pSlice.filter((b) => b.isLegal).length;

  const formatOv = (lb: number) => `${Math.floor(lb / 6)}.${lb % 6}`;
  const bowlerRaw = match.currentBowler ? bowlMap.get(match.currentBowler) : undefined;

  return {
    striker: match.striker
      ? { name: match.striker, ...(batMap.get(match.striker) ?? { runs: 0, balls: 0, fours: 0, sixes: 0 }) }
      : null,
    nonStriker: match.nonStriker
      ? { name: match.nonStriker, ...(batMap.get(match.nonStriker) ?? { runs: 0, balls: 0, fours: 0, sixes: 0 }) }
      : null,
    bowler: match.currentBowler
      ? {
          name: match.currentBowler,
          runs: bowlerRaw?.runs ?? 0,
          overs: formatOv(bowlerRaw?.legalBalls ?? 0),
          wickets: bowlerRaw?.wickets ?? 0,
          econ:
            bowlerRaw && bowlerRaw.legalBalls > 0
              ? ((bowlerRaw.runs / bowlerRaw.legalBalls) * 6).toFixed(2)
              : '0.00',
        }
      : null,
    partnershipRuns,
    partnershipBalls,
    last12Runs: innBalls.slice(-12).reduce((s, b) => s + b.runs + b.extras, 0),
    last12Wickets: innBalls.slice(-12).filter((b) => b.isWicket).length,
    totalFours: innBalls.filter((b) => b.runs === 4 && b.extraType === 'NONE').length,
    totalSixes: innBalls.filter((b) => b.runs === 6 && b.extraType === 'NONE').length,
  };
}

export function LiveMatchPulseRail({
  match,
  balls,
  winProb,
  summaries,
}: {
  match: Match;
  balls: Ball[];
  winProb: WinProbabilityReport | undefined;
  summaries: InningsSummaryData[];
}) {
  const active = computeActiveStats(balls, match);
  const teamAPct = winProb ? Math.round(winProb.teamAProbability) : 50;
  const teamBPct = winProb ? Math.round(winProb.teamBProbability) : 50;

  return (
    <aside
      className="flex flex-col gap-3.5 h-full lg:overflow-y-auto pr-0.5"
      aria-label="Match pulse sidebar"
    >
      {/* On The Crease */}
      <Card className="border-pitch-400/30 overflow-hidden">
        <CardHeader className="py-3 px-4 bg-gradient-to-r from-[#FFAA00]/12 to-transparent">
          <CardTitle className="text-sm flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-pitch-400" aria-hidden="true" />
            At The Crease
          </CardTitle>
          <Badge variant="warning" className="text-[9px] py-0 px-1.5">
            Live
          </Badge>
        </CardHeader>
        <CardContent className="p-4 space-y-3">
          {[active.striker, active.nonStriker].map(
            (batter, i) =>
              batter && (
                <div
                  key={`${batter.name}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-xl bg-navy-900/90 border border-slate-400/15 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                      {batter.name}
                      {i === 0 && (
                        <span className="h-1.5 w-1.5 rounded-full bg-pitch-400 shrink-0" title="On strike" />
                      )}
                    </p>
                    <p className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                      {batter.fours}×4 · {batter.sixes}×6
                    </p>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <span className="text-base font-black text-pitch-300">{batter.runs}</span>
                    <span className="text-xs text-slate-400 ml-1">({batter.balls})</span>
                  </div>
                </div>
              )
          )}

          {/* Partnership bar */}
          <div className="flex items-center justify-between rounded-xl border border-[#9E7BFF]/30 bg-[#9E7BFF]/10 px-3 py-2 text-xs">
            <span className="font-semibold text-[#E2D6FF]">Partnership</span>
            <span className="font-extrabold text-white tabular-nums">
              {active.partnershipRuns} ({active.partnershipBalls}b)
            </span>
          </div>

          {/* Current Bowler */}
          {active.bowler && (
            <div className="pt-2 border-t border-slate-400/15 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-brand-blue">
                  Bowling
                </p>
                <p className="text-xs font-bold text-white truncate">{active.bowler.name}</p>
              </div>
              <div className="text-right tabular-nums shrink-0">
                <p className="text-sm font-black text-white">
                  {active.bowler.wickets}/{active.bowler.runs}{' '}
                  <span className="text-[11px] font-semibold text-slate-400">
                    ({active.bowler.overs})
                  </span>
                </p>
                <p className="text-[10px] text-brand-blue font-semibold">
                  Econ {active.bowler.econ}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Match Pulse Metrics */}
      <Card className="border-slate-400/20">
        <CardHeader className="py-3 px-4">
          <CardTitle className="text-sm flex items-center gap-2">
            <Flame className="h-4 w-4 text-brand-blue" aria-hidden="true" />
            Innings Pulse
          </CardTitle>
          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
            Last 12 Balls
          </span>
        </CardHeader>
        <CardContent className="p-4 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl bg-navy-900/85 border border-slate-400/15 p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Recent Runs</p>
            <p className="text-xl font-black text-pitch-400 tabular-nums mt-0.5">
              {active.last12Runs}
            </p>
          </div>
          <div className="rounded-xl bg-navy-900/85 border border-slate-400/15 p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Wickets Lost</p>
            <p className="text-xl font-black text-rose-300 tabular-nums mt-0.5">
              {active.last12Wickets}
            </p>
          </div>
          <div className="rounded-xl bg-navy-900/85 border border-slate-400/15 p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Total Fours</p>
            <p className="text-xl font-black text-brand-blue tabular-nums mt-0.5">
              {active.totalFours}
            </p>
          </div>
          <div className="rounded-xl bg-navy-900/85 border border-slate-400/15 p-2.5">
            <p className="text-[10px] uppercase tracking-wider text-slate-400">Total Sixes</p>
            <p className="text-xl font-black text-brand-purple tabular-nums mt-0.5">
              {active.totalSixes}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Compact AI Win Probability & Shot Map CTA */}
      <Card className="border-brand-blue/30 bg-gradient-to-br from-[#251E44] to-[#131122] mt-auto">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-white">
              <BrainCircuit className="h-4 w-4 text-brand-blue" aria-hidden="true" />
              Win Probability
            </span>
            <Badge variant="info" className="text-[9px] py-0 px-1.5">
              Est.
            </Badge>
          </div>

          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="text-xs font-semibold text-slate-300">
              {winProb?.teamA ?? match.teamA}{' '}
              <strong className="text-lg font-black text-pitch-400 ml-1">{teamAPct}%</strong>
            </span>
            <span className="text-xs font-semibold text-slate-300">
              <strong className="text-lg font-black text-brand-blue mr-1">{teamBPct}%</strong>
              {winProb?.teamB ?? match.teamB}
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-navy-950">
            <div
              className="h-full bg-gradient-to-r from-pitch-600 to-pitch-300 transition-all duration-500"
              style={{ width: `${teamAPct}%` }}
            />
            <div
              className="h-full bg-gradient-to-r from-[#FF6B4A] to-[#FF9D85] transition-all duration-500"
              style={{ width: `${teamBPct}%` }}
            />
          </div>

          {winProb?.explanation && (
            <p className="text-[11px] text-slate-300 leading-snug">{winProb.explanation}</p>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <Link
              to="/intelligence"
              className="flex items-center justify-center gap-1 rounded-xl border border-pitch-400/40 bg-pitch-500/15 py-2 text-[11px] font-bold text-pitch-300 hover:bg-pitch-500/25 transition-colors"
            >
              <Crosshair className="h-3 w-3" />
              Shot Map
            </Link>
            <Link
              to="/analytics"
              className="flex items-center justify-center gap-1 rounded-xl border border-[#9E7BFF]/45 bg-[#9E7BFF]/15 py-2 text-[11px] font-bold text-[#E2D6FF] hover:bg-[#9E7BFF]/25 transition-colors"
            >
              <TrendingUp className="h-3 w-3" />
              Battles
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Stacked Innings Summaries (zero empty half-column!) */}
      {summaries.map((item) => (
        <Card
          key={`${item.matchId}-rail-inn-${item.innings}`}
          className="border-pitch-400/25"
        >
          <CardHeader className="py-2.5 px-4">
            <CardTitle className="text-xs flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-pitch-400" aria-hidden="true" />
              Inn {item.innings} Summary · {item.team}
            </CardTitle>
            <Badge variant={item.source === 'gemini' ? 'success' : 'info'} className="text-[9px] py-0 px-1.5">
              {item.score}/{item.wickets}
            </Badge>
          </CardHeader>
          <CardContent className="p-3.5 space-y-2">
            <p className="text-xs text-slate-300 leading-relaxed">{item.summary}</p>
            <ul className="space-y-1">
              {item.highlights.map((h, idx) => (
                <li
                  key={idx}
                  className="text-[11px] text-slate-200 rounded-lg bg-navy-900/75 border border-slate-400/15 px-2.5 py-1.5"
                >
                  • {h}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
    </aside>
  );
}

