import { useQuery } from '@tanstack/react-query';
import { Flame } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { api } from '@/lib/api';

function getCellTone(runs: number, wickets: number): string {
  if (wickets >= 1) return 'bg-rose-500/25 border-rose-400/50 text-rose-100';
  if (runs <= 5) return 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200';
  if (runs <= 10) return 'bg-amber-400/20 border-amber-300/45 text-amber-100';
  return 'bg-[#FF6B4A]/25 border-[#FF6B4A]/55 text-[#FFD2C6]';
}

export function BowlingSpellsGrid({ matchId = 'demo' }: { matchId?: string }) {
  const query = useQuery({
    queryKey: ['bowling-spells', matchId],
    queryFn: () => api.getBowlingSpells(matchId),
    refetchInterval: 8_000,
  });

  const spells = query.data?.spells ?? [];
  if (spells.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Flame className="h-4 w-4 text-brand-blue" />
          Bowler Economy Heat Grid &amp; Spell Tracker
        </CardTitle>
        <div className="flex flex-wrap gap-1.5 text-[10px]">
          <Badge variant="success">≤5 Tight</Badge>
          <Badge variant="warning">6–10 Even</Badge>
          <Badge variant="live">11+ Expensive</Badge>
          <Badge variant="danger">Wicket Over</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {spells.map((s) => (
          <div
            key={s.bowler}
            className="rounded-2xl border border-white/[0.07] bg-navy-900/75 p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-white">{s.bowler}</p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {s.overs} ov · {s.dots} dots · {s.foursConceded}×4 · {s.sixesConceded}×6
                </p>
              </div>
              <div className="text-right tabular-nums">
                <p className="text-sm font-black text-white">
                  {s.wickets}/{s.runsConceded}
                </p>
                <p className="text-[11px] font-semibold text-pitch-300">
                  Econ {s.economy.toFixed(2)}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {s.overBreakdown.map((ov) => (
                <div
                  key={`${s.bowler}-${ov.innings}-${ov.over}`}
                  title={`Inn ${ov.innings} Over ${ov.over}: ${ov.runs} runs, ${ov.wickets}w, ${ov.dots} dots`}
                  className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold tabular-nums ${getCellTone(ov.runs, ov.wickets)}`}
                >
                  Ov {ov.over}: {ov.runs}r{ov.wickets > 0 ? ` · ${ov.wickets}W` : ''}
                </div>
              ))}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

