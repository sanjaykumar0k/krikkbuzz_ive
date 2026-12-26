import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Info, Swords, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { BowlingSpellsGrid } from '@/components/match/BowlingSpellsGrid';
import { api } from '@/lib/api';

export function PlayerAnalyticsPage() {
  const matchId = 'demo';
  const [playerA, setPlayerA] = useState<string>('');
  const [playerB, setPlayerB] = useState<string>('');

  const playersQuery = useQuery({
    queryKey: ['match-players', matchId],
    queryFn: () => api.getPlayers(matchId),
    refetchInterval: 8_000,
  });

  useEffect(() => {
    const list = playersQuery.data?.players ?? [];
    if (list.length > 0 && !playerA) {
      const firstBatter = list.find((p) => p.ballsFaced > 0) ?? list[0];
      setPlayerA(firstBatter.name);
      const firstBowler =
        list.find((p) => p.name !== firstBatter.name && p.legalBallsBowled > 0) ??
        list.find((p) => p.name !== firstBatter.name) ??
        firstBatter;
      setPlayerB(firstBowler.name);
    }
  }, [playersQuery.data, playerA]);

  const battleQuery = useQuery({
    queryKey: ['player-battle', matchId, playerA, playerB],
    queryFn: () => api.getPlayerBattle(matchId, playerA || undefined, playerB || undefined),
    enabled: Boolean(playerA && playerB),
    refetchInterval: 8_000,
  });

  const battle = battleQuery.data;
  const players = playersQuery.data?.players ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Fight-Night Split Versus Header */}
      <div className="page-hero-royal rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-purple/45 bg-brand-purple/20 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#E2D6FF]">
            <Swords className="h-3.5 w-3.5" aria-hidden="true" />
            Player Battle · Fight Card
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Head-to-Head &amp; Performance Comparison
          </h1>
          <p className="text-sm text-slate-300">
            100% verified statistics computed directly from PostgreSQL deliveries. No fabricated career numbers.
          </p>
        </div>

        {/* Selectors */}
        <div className="flex flex-wrap items-center gap-2.5 bg-navy-950/75 border border-white/[0.1] rounded-2xl p-2.5">
          <select
            aria-label="Select Player A"
            value={playerA}
            onChange={(e) => setPlayerA(e.target.value)}
            className="rounded-xl border border-pitch-400/50 bg-navy-900 px-3 py-2 text-xs font-bold text-pitch-300 focus:outline-none focus:ring-2 focus:ring-pitch-500"
          >
            {players.map((p) => (
              <option key={p.name} value={p.name} className="text-white">
                {p.name} ({p.roleHint})
              </option>
            ))}
          </select>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#FFC947] to-[#FF6B4A] text-[10px] font-black text-[#170E02] shadow-md">
            VS
          </span>
          <select
            aria-label="Select Player B"
            value={playerB}
            onChange={(e) => setPlayerB(e.target.value)}
            className="rounded-xl border border-brand-blue/50 bg-navy-900 px-3 py-2 text-xs font-bold text-[#FFD2C6] focus:outline-none focus:ring-2 focus:ring-brand-blue"
          >
            {players.map((p) => (
              <option key={p.name} value={p.name} className="text-white">
                {p.name} ({p.roleHint})
              </option>
            ))}
          </select>
        </div>
      </div>

      {playersQuery.isLoading || battleQuery.isLoading ? (
        <div className="grid md:grid-cols-2 gap-4">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      ) : !battle?.playerA || !battle?.playerB ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No player data yet"
          description="Once deliveries are bowled in the match, full batting and bowling comparisons will appear here."
        />
      ) : (
        <>
          {/* Side-by-side Comparison Cards */}
          <div className="grid md:grid-cols-2 gap-4">
            {[
              { player: battle.playerA, accent: 'border-pitch-500/35', text: 'text-pitch-400', label: 'Player A' },
              { player: battle.playerB, accent: 'border-brand-blue/35', text: 'text-brand-blue', label: 'Player B' },
            ].map(({ player, accent, text, label }) => (
              <Card key={player.name} className={accent}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                        {label} · {player.roleHint}
                      </p>
                      <CardTitle className={`text-xl mt-0.5 ${text}`}>{player.name}</CardTitle>
                    </div>
                    {player.dismissed && <Badge variant="danger">OUT</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 text-center">
                  <StatBox label="Runs" value={player.runs} highlight={text} />
                  <StatBox label="Balls" value={player.ballsFaced} />
                  <StatBox label="Strike Rate" value={player.strikeRate.toFixed(1)} />
                  <StatBox label="4s / 6s" value={`${player.fours} / ${player.sixes}`} />
                  <StatBox label="Wickets" value={player.wickets} highlight="text-brand-purple" />
                  <StatBox label="Overs" value={player.oversBowled} />
                  <StatBox label="Economy" value={player.economy.toFixed(2)} />
                  <StatBox label="Runs Conc." value={player.runsConceded} />
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Interactive Comparison Bar Chart */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <BarChart3 className="h-4 w-4 text-pitch-400" aria-hidden="true" />
                Direct Stat Comparison
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5">
              {battle.comparisonChart.map((row) => {
                const maxVal = Math.max(row.playerA, row.playerB, 1);
                const pctA = Math.round((row.playerA / maxVal) * 100);
                const pctB = Math.round((row.playerB / maxVal) * 100);
                return (
                  <div key={row.metric} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-pitch-400 tabular-nums w-16">{row.playerA}</span>
                      <span className="text-slate-300">{row.metric}</span>
                      <span className="text-brand-blue tabular-nums w-16 text-right">{row.playerB}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 h-2.5">
                      <div className="bg-navy-900 rounded-l-full overflow-hidden flex justify-end">
                        <div
                          className="h-full bg-gradient-to-l from-pitch-400 to-pitch-600 transition-all duration-500"
                          style={{ width: `${pctA}%` }}
                        />
                      </div>
                      <div className="bg-navy-900 rounded-r-full overflow-hidden flex justify-start">
                        <div
                          className="h-full bg-gradient-to-r from-[#FF6B4A] to-[#FF947B] transition-all duration-500"
                          style={{ width: `${pctB}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              <div className="flex justify-center gap-6 pt-2 text-[11px] font-semibold">
                <span className="flex items-center gap-1.5 text-pitch-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-pitch-500" />
                  {battle.playerA.name}
                </span>
                <span className="flex items-center gap-1.5 text-brand-blue">
                  <span className="h-2.5 w-2.5 rounded-full bg-brand-blue" />
                  {battle.playerB.name}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Verified Head-to-Head */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <TrendingUp className="h-4 w-4 text-brand-purple" aria-hidden="true" />
                  Direct Head-to-Head (Current Match Database)
                </CardTitle>
                <Badge variant={battle.headToHead.available ? 'success' : 'warning'} className="gap-1">
                  <Info className="h-3 w-3" />
                  {battle.headToHead.available ? 'Verified DB Data' : 'Unavailable'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-[#94A3B8] mb-3">{battle.headToHead.note}</p>
              {battle.headToHead.available && (
                <div className="grid sm:grid-cols-2 gap-3">
                  {battle.headToHead.matchups.map((m) => (
                    <div
                      key={`${m.batsman}-${m.bowler}`}
                      className="rounded-xl border border-white/[0.07] bg-navy-900/80 p-4 space-y-2"
                    >
                      <p className="text-xs font-bold text-white">
                        {m.batsman} <span className="text-[#94A3B8]">vs</span> {m.bowler}
                      </p>
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="rounded-lg bg-navy-850 p-2">
                          <p className="text-[10px] text-[#94A3B8]">Runs (Balls)</p>
                          <p className="font-extrabold text-pitch-400 tabular-nums">
                            {m.runs} ({m.balls})
                          </p>
                        </div>
                        <div className="rounded-lg bg-navy-850 p-2">
                          <p className="text-[10px] text-[#94A3B8]">Strike Rate</p>
                          <p className="font-extrabold text-brand-blue tabular-nums">{m.strikeRate}</p>
                        </div>
                        <div className="rounded-lg bg-navy-850 p-2">
                          <p className="text-[10px] text-[#94A3B8]">Wickets</p>
                          <p className="font-extrabold text-rose-400 tabular-nums">{m.wickets}</p>
                        </div>
                      </div>
                      <p className="text-[11px] text-[#94A3B8] tabular-nums">
                        {m.fours} fours · {m.sixes} sixes · {m.dotBalls} dot balls
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Bowler Economy Heat Grid & Spell Tracker */}
          <BowlingSpellsGrid matchId={matchId} />

          {/* All Match Players Table */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">All Active Match Players</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-white/[0.06] text-[#94A3B8]">
                    <th className="py-2 pr-3 font-semibold">Player</th>
                    <th className="py-2 px-2 text-right font-semibold">Runs</th>
                    <th className="py-2 px-2 text-right font-semibold">Balls</th>
                    <th className="py-2 px-2 text-right font-semibold">SR</th>
                    <th className="py-2 px-2 text-right font-semibold">4s/6s</th>
                    <th className="py-2 px-2 text-right font-semibold">Wkts</th>
                    <th className="py-2 pl-2 text-right font-semibold">Econ</th>
                  </tr>
                </thead>
                <tbody>
                  {players.map((p) => (
                    <tr
                      key={p.name}
                      onClick={() => setPlayerA(p.name)}
                      className="border-b border-white/[0.04] hover:bg-navy-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 pr-3 font-semibold text-white">{p.name}</td>
                      <td className="py-2.5 px-2 text-right text-pitch-400 font-bold tabular-nums">{p.runs}</td>
                      <td className="py-2.5 px-2 text-right text-[#94A3B8] tabular-nums">{p.ballsFaced}</td>
                      <td className="py-2.5 px-2 text-right text-slate-200 tabular-nums">{p.strikeRate.toFixed(1)}</td>
                      <td className="py-2.5 px-2 text-right text-slate-200 tabular-nums">
                        {p.fours}/{p.sixes}
                      </td>
                      <td className="py-2.5 px-2 text-right text-brand-purple font-bold tabular-nums">{p.wickets}</td>
                      <td className="py-2.5 pl-2 text-right text-brand-blue tabular-nums">{p.economy.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function StatBox({
  label,
  value,
  highlight = 'text-white',
}: {
  label: string;
  value: string | number;
  highlight?: string;
}) {
  return (
    <div className="rounded-xl bg-navy-900/80 border border-white/[0.06] p-2.5">
      <p className="text-[10px] uppercase tracking-wider text-[#94A3B8]">{label}</p>
      <p className={`text-base font-extrabold tabular-nums mt-0.5 ${highlight}`}>{value}</p>
    </div>
  );
}
