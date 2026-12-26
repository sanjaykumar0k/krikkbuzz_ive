import { ClipboardList } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import type { Ball, Match } from '@/lib/types';
import { formatOvers } from '@/lib/utils';

export function MatchScorecardStrip({
  match,
  balls,
}: {
  match: Match;
  balls: Ball[];
}) {
  const inningsBalls = balls.filter((b) => b.innings === match.currentInnings);

  const battersMap = new Map<
    string,
    {
      name: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      outText: string | null;
    }
  >();
  const bowlersMap = new Map<
    string,
    {
      name: string;
      legalBalls: number;
      runs: number;
      wickets: number;
    }
  >();

  let extras = 0;
  let totalFours = 0;
  let totalSixes = 0;
  let runningScore = 0;
  let runningWickets = 0;
  const fallOfWickets: Array<{
    wicketNumber: number;
    scoreAtFall: number;
    overLabel: string;
    batsman: string;
    bowler: string;
    wicketType: string;
  }> = [];

  for (const b of inningsBalls) {
    extras += b.extras;
    runningScore += b.runs + b.extras;
    const bat = battersMap.get(b.batsman) ?? {
      name: b.batsman,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      outText: null,
    };
    if (b.extraType === 'NONE' || b.extraType === 'NO_BALL') bat.runs += b.runs;
    if (b.isLegal && b.extraType !== 'BYE' && b.extraType !== 'LEG_BYE') bat.balls += 1;
    if (b.runs === 4 && b.extraType === 'NONE') {
      bat.fours += 1;
      totalFours += 1;
    }
    if (b.runs === 6 && b.extraType === 'NONE') {
      bat.sixes += 1;
      totalSixes += 1;
    }
    if (b.isWicket) {
      runningWickets += 1;
      bat.outText = `${b.wicketType ?? 'out'} b ${b.bowler}`;
      fallOfWickets.push({
        wicketNumber: runningWickets,
        scoreAtFall: runningScore,
        overLabel: `${b.over}.${b.ball}`,
        batsman: b.batsman,
        bowler: b.bowler,
        wicketType: b.wicketType ?? 'out',
      });
    }
    battersMap.set(b.batsman, bat);

    const bowl = bowlersMap.get(b.bowler) ?? {
      name: b.bowler,
      legalBalls: 0,
      runs: 0,
      wickets: 0,
    };
    if (b.extraType !== 'BYE' && b.extraType !== 'LEG_BYE') {
      bowl.runs += b.runs + b.extras;
    }
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.isWicket) bowl.wickets += 1;
    bowlersMap.set(b.bowler, bowl);
  }

  const batters = Array.from(battersMap.values());
  const bowlers = Array.from(bowlersMap.values());

  return (
    <Card className="border-white/[0.09] overflow-hidden">
      <CardHeader className="py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-pitch-500/15 text-pitch-400">
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <CardTitle>
            {match.battingTeam} Scorecard · Innings {match.currentInnings}
          </CardTitle>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="muted" className="tabular-nums">
            {totalFours} Fours · {totalSixes} Sixes
          </Badge>
          <Badge variant="info" className="tabular-nums">
            Extras {extras}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {inningsBalls.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={<ClipboardList className="h-5 w-5" />}
              title="No scorecard data yet"
              description="Batting and bowling figures appear here automatically once play begins."
            />
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {/* Batting table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-navy-900/70 text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pl-5 pr-3">Batter</th>
                    <th className="py-2.5 px-2 text-right">R</th>
                    <th className="py-2.5 px-2 text-right">B</th>
                    <th className="py-2.5 px-2 text-right">4s</th>
                    <th className="py-2.5 px-2 text-right">6s</th>
                    <th className="py-2.5 pl-2 pr-5 text-right">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {batters.map((bat) => {
                    const sr = bat.balls > 0 ? ((bat.runs / bat.balls) * 100).toFixed(1) : '0.0';
                    const isCrease =
                      bat.name === match.striker || bat.name === match.nonStriker;
                    return (
                      <tr key={bat.name} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pl-5 pr-3">
                          <p className="font-semibold text-white">
                            {bat.name}
                            {bat.name === match.striker && (
                              <span className="text-pitch-400 ml-1">*</span>
                            )}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {bat.outText ?? (isCrease ? 'batting' : 'not out')}
                          </p>
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-white tabular-nums">
                          {bat.runs}
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-400 tabular-nums">
                          {bat.balls}
                        </td>
                        <td className="py-2.5 px-2 text-right text-pitch-400 tabular-nums">
                          {bat.fours}
                        </td>
                        <td className="py-2.5 px-2 text-right text-amber-300 tabular-nums">
                          {bat.sixes}
                        </td>
                        <td className="py-2.5 pl-2 pr-5 text-right text-slate-300 tabular-nums">
                          {sr}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Bowling table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-navy-900/70 text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pl-5 pr-3">Bowler ({match.bowlingTeam})</th>
                    <th className="py-2.5 px-2 text-right">O</th>
                    <th className="py-2.5 px-2 text-right">R</th>
                    <th className="py-2.5 px-2 text-right">W</th>
                    <th className="py-2.5 pl-2 pr-5 text-right">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {bowlers.map((bowl) => {
                    const econ =
                      bowl.legalBalls > 0
                        ? ((bowl.runs * 6) / bowl.legalBalls).toFixed(2)
                        : '0.00';
                    return (
                      <tr key={bowl.name} className="hover:bg-white/[0.02]">
                        <td className="py-2.5 pl-5 pr-3 font-semibold text-white">
                          {bowl.name}
                          {bowl.name === match.currentBowler && (
                            <span className="ml-1.5 text-[10px] text-amber-300 font-bold">
                              •
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-300 tabular-nums">
                          {formatOvers(bowl.legalBalls)}
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-300 tabular-nums">
                          {bowl.runs}
                        </td>
                        <td className="py-2.5 px-2 text-right font-extrabold text-rose-300 tabular-nums">
                          {bowl.wickets}
                        </td>
                        <td className="py-2.5 pl-2 pr-5 text-right text-slate-300 tabular-nums">
                          {econ}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Fall of Wickets Timeline */}
            <div className="px-5 py-4 space-y-2.5 bg-navy-900/45">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Fall of Wickets
                </p>
                <Badge variant="danger" className="text-[10px] py-0 px-2 tabular-nums">
                  {fallOfWickets.length} wkt{fallOfWickets.length === 1 ? '' : 's'}
                </Badge>
              </div>
              {fallOfWickets.length === 0 ? (
                <p className="text-xs text-slate-400">No wickets lost yet in this innings.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {fallOfWickets.map((fow) => (
                    <div
                      key={`${fow.wicketNumber}-${fow.overLabel}`}
                      className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-3 py-1.5 text-[11px]"
                    >
                      <span className="font-extrabold text-rose-200 tabular-nums">
                        {fow.wicketNumber}-{fow.scoreAtFall}
                      </span>{' '}
                      <span className="text-white font-semibold">{fow.batsman}</span>{' '}
                      <span className="text-slate-400 tabular-nums">({fow.overLabel})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

