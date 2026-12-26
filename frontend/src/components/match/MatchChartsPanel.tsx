import { Activity, BarChart3 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import type { Ball, Match } from '@/lib/types';
import { cn } from '@/lib/utils';

interface OverPoint {
  over: number;
  cumulativeRuns: number;
  runsInOver: number;
  wicketsInOver: number;
}

function buildInningsSeries(balls: Ball[], innings: number): OverPoint[] {
  const filtered = balls
    .filter((b) => b.innings === innings)
    .sort((a, b) => a.seq - b.seq);
  if (filtered.length === 0) return [];

  const byOver = new Map<number, { runs: number; wickets: number }>();
  for (const b of filtered) {
    const entry = byOver.get(b.over) ?? { runs: 0, wickets: 0 };
    entry.runs += b.runs + b.extras;
    if (b.isWicket) entry.wickets += 1;
    byOver.set(b.over, entry);
  }

  let running = 0;
  const points: OverPoint[] = [];
  for (const [over, val] of Array.from(byOver.entries()).sort((a, b) => a[0] - b[0])) {
    running += val.runs;
    points.push({
      over: over + 1,
      cumulativeRuns: running,
      runsInOver: val.runs,
      wicketsInOver: val.wickets,
    });
  }
  return points;
}

export function MatchChartsPanel({
  match,
  balls,
}: {
  match: Match;
  balls: Ball[];
}) {
  const inn1 = buildInningsSeries(balls, 1);
  const inn2 = buildInningsSeries(balls, 2);

  if (inn1.length === 0 && inn2.length === 0) {
    return (
      <Card>
        <CardContent className="p-6">
          <EmptyState
            icon={<Activity className="h-5 w-5" />}
            title="Charts unlock after over 1"
            description="The classic Run-Rate Worm Graph and Manhattan Bar Chart populate live as overs complete."
          />
        </CardContent>
      </Card>
    );
  }

  // Worm graph geometry
  const maxOver = Math.max(
    1,
    inn1[inn1.length - 1]?.over ?? 0,
    inn2[inn2.length - 1]?.over ?? 0
  );
  const maxCumRuns = Math.max(
    20,
    inn1[inn1.length - 1]?.cumulativeRuns ?? 0,
    inn2[inn2.length - 1]?.cumulativeRuns ?? 0
  );

  const svgW = 560;
  const svgH = 210;
  const padL = 36;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const innerW = svgW - padL - padR;
  const innerH = svgH - padT - padB;

  const toX = (over: number) => padL + (over / maxOver) * innerW;
  const toY = (runs: number) => padT + innerH - (runs / maxCumRuns) * innerH;

  const toPath = (series: OverPoint[]) => {
    if (series.length === 0) return '';
    return [`M ${toX(0)} ${toY(0)}`, ...series.map((p) => `L ${toX(p.over)} ${toY(p.cumulativeRuns)}`)].join(' ');
  };

  // Manhattan chart for active innings
  const activeSeries = match.currentInnings === 2 && inn2.length > 0 ? inn2 : inn1;
  const maxOverRuns = Math.max(12, ...activeSeries.map((p) => p.runsInOver));

  // Head-to-head chase delta at current over (when Innings 2 is active)
  const latestInn2 = inn2[inn2.length - 1];
  const sameOverInn1 = latestInn2
    ? inn1.find((p) => p.over === latestInn2.over) ?? inn1[inn1.length - 1]
    : undefined;
  const chaseDelta =
    latestInn2 && sameOverInn1
      ? latestInn2.cumulativeRuns - sameOverInn1.cumulativeRuns
      : null;

  return (
    <div className="space-y-4">
      {/* Classic Run-Rate Worm Graph */}
      <Card className="border-white/[0.09]">
        <CardHeader className="py-3.5">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-pitch-400" aria-hidden="true" />
            <CardTitle>Classic Worm Graph</CardTitle>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 text-pitch-400">
              <span className="h-2 w-2 rounded-full bg-pitch-400" />
              {match.teamA} (Inn 1)
            </span>
            {inn2.length > 0 && (
              <span className="inline-flex items-center gap-1.5 text-brand-blue">
                <span className="h-2 w-2 rounded-full bg-brand-blue" />
                {match.teamB} (Inn 2)
              </span>
            )}
            {chaseDelta !== null && (
              <Badge variant={chaseDelta >= 0 ? 'success' : 'danger'} className="text-[10px] py-0 px-2 tabular-nums">
                {chaseDelta >= 0 ? `+${chaseDelta} ahead` : `${chaseDelta} behind`} vs Inn 1
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-4">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-auto overflow-visible"
            role="img"
            aria-label="Run rate worm graph comparing cumulative runs across overs"
          >
            {/* Horizontal grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const val = Math.round(maxCumRuns * t);
              const y = toY(val);
              return (
                <g key={t}>
                  <line
                    x1={padL}
                    x2={svgW - padR}
                    y1={y}
                    y2={y}
                    stroke="rgba(255,255,255,0.07)"
                    strokeDasharray={t === 0 ? undefined : '4 4'}
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#94A3B8"
                  >
                    {val}
                  </text>
                </g>
              );
            })}

            {/* X-axis over labels */}
            {Array.from({ length: maxOver + 1 }, (_, i) => i)
              .filter((ov) => maxOver <= 10 || ov % 2 === 0 || ov === maxOver)
              .map((ov) => (
                <text
                  key={ov}
                  x={toX(ov)}
                  y={svgH - 6}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748B"
                >
                  {ov}
                </text>
              ))}

            {/* Innings 1 worm */}
            {inn1.length > 0 && (
              <>
                <path
                  d={toPath(inn1)}
                  fill="none"
                  stroke="#FFAA00"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {inn1
                  .filter((p) => p.wicketsInOver > 0)
                  .map((p) => (
                    <circle
                      key={`w1-${p.over}`}
                      cx={toX(p.over)}
                      cy={toY(p.cumulativeRuns)}
                      r="5"
                      fill="#F43F5E"
                      stroke="#060B17"
                      strokeWidth="2"
                    >
                      <title>
                        Inn 1 Ov {p.over}: {p.cumulativeRuns} runs ({p.wicketsInOver} wkt)
                      </title>
                    </circle>
                  ))}
              </>
            )}

            {/* Innings 2 worm */}
            {inn2.length > 0 && (
              <>
                <path
                  d={toPath(inn2)}
                  fill="none"
                  stroke="#FF6B4A"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {inn2
                  .filter((p) => p.wicketsInOver > 0)
                  .map((p) => (
                    <circle
                      key={`w2-${p.over}`}
                      cx={toX(p.over)}
                      cy={toY(p.cumulativeRuns)}
                      r="5"
                      fill="#F43F5E"
                      stroke="#060B17"
                      strokeWidth="2"
                    >
                      <title>
                        Inn 2 Ov {p.over}: {p.cumulativeRuns} runs ({p.wicketsInOver} wkt)
                      </title>
                    </circle>
                  ))}
              </>
            )}
          </svg>
          <p className="mt-2 text-[10px] text-slate-500 text-right">
            Red dots indicate wickets falling in that over.
          </p>
        </CardContent>
      </Card>

      {/* Manhattan Over-by-Over Chart */}
      <Card className="border-white/[0.09]">
        <CardHeader className="py-3.5">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-amber-300" aria-hidden="true" />
            <CardTitle>Manhattan Chart · Inn {match.currentInnings}</CardTitle>
          </div>
          <Badge variant="muted" className="tabular-nums">
            {activeSeries.length} overs
          </Badge>
        </CardHeader>
        <CardContent className="p-4">
          <div className="h-40 flex items-end gap-1.5 overflow-x-auto pb-1">
            {activeSeries.map((pt) => {
              const hPct = Math.max(10, (pt.runsInOver / maxOverRuns) * 100);
              const color =
                pt.runsInOver >= 11
                  ? 'bg-gradient-to-t from-[#E69100] to-[#FFC947]'
                  : pt.runsInOver >= 6
                    ? 'bg-gradient-to-t from-[#E65335] to-[#FF6B4A]'
                    : 'bg-gradient-to-t from-[#7C5CE0] to-[#9E7BFF]';
              return (
                <div
                  key={pt.over}
                  title={`Over ${pt.over}: ${pt.runsInOver} runs, ${pt.wicketsInOver} wicket(s)`}
                  className="flex flex-col items-center justify-end h-full min-w-[26px] flex-1 gap-1"
                >
                  <span className="text-[9px] font-bold text-slate-300 tabular-nums">
                    {pt.runsInOver}
                  </span>
                  <div className="relative w-full max-w-[30px] flex-1 flex items-end">
                    <div
                      style={{ height: `${hPct}%` }}
                      className={cn('w-full rounded-t-md relative transition-all', color)}
                    >
                      {pt.wicketsInOver > 0 && (
                        <span className="absolute -top-2 left-1/2 -translate-x-1/2 h-3.5 w-3.5 rounded-full bg-rose-500 text-[8px] font-extrabold text-white flex items-center justify-center ring-2 ring-navy-950">
                          W
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="text-[9px] text-slate-500 tabular-nums">
                    {pt.over}
                  </span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

