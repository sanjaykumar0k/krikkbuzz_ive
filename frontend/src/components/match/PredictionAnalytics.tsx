import { useState } from 'react';
import { BarChart3, Flame, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import type {
  CompletedOverSummary,
  PredictionBucket,
  PredictionInsights,
} from '@/lib/types';
import { cn } from '@/lib/utils';

const BUCKET_COLORS: Record<
  PredictionBucket,
  { bar: string; fill: string; text: string; label: string }
> = {
  '0-5': {
    bar: 'bg-sky-400',
    fill: '#38bdf8',
    text: 'text-sky-300',
    label: '0–5 Runs',
  },
  '6-10': {
    bar: 'bg-pitch-500',
    fill: '#10b981',
    text: 'text-pitch-400',
    label: '6–10 Runs',
  },
  '11+': {
    bar: 'bg-amber-400',
    fill: '#fbbf24',
    text: 'text-amber-300',
    label: '11+ Runs',
  },
};

export function PredictionAnalytics({
  insights,
  isLoading,
}: {
  insights?: PredictionInsights;
  isLoading: boolean;
}) {
  const [hoveredOver, setHoveredOver] = useState<CompletedOverSummary | null>(null);

  if (isLoading) {
    return <Skeleton className="h-72 w-full rounded-2xl" />;
  }

  const overs = insights?.recentOvers ?? [];
  const avg = insights?.averageRunsPerOver ?? 0;
  const maxRuns = Math.max(15, ...overs.map((o) => o.runs), Math.ceil(avg + 2));
  const avgLinePct = Math.min(96, Math.max(4, (avg / maxRuns) * 100));

  const activeOver = hoveredOver ?? overs[overs.length - 1] ?? null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-pitch-400" aria-hidden="true" />
          <CardTitle>Over-by-Over Form Guide</CardTitle>
        </div>
        {insights && (
          <div className="flex items-center gap-2">
            <Badge
              variant={
                insights.phase === 'Death Overs'
                  ? 'danger'
                  : insights.phase === 'Powerplay'
                    ? 'warning'
                    : 'info'
              }
            >
              <Flame className="h-3 w-3" aria-hidden="true" />
              {insights.phase}
            </Badge>
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        {overs.length === 0 ? (
          <EmptyState
            icon={<TrendingUp className="h-5 w-5" />}
            title="Waiting for completed overs"
            description="Once the first full over finishes, real run-rate trends and bucket odds will appear here."
          />
        ) : (
          <>
            {/* Interactive summary bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-navy-900/70 px-3.5 py-2.5 text-xs">
              {activeOver ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-white">{activeOver.label}</span>
                  <span
                    className={cn(
                      'font-extrabold tabular-nums',
                      BUCKET_COLORS[activeOver.bucket].text
                    )}
                  >
                    {activeOver.runs} runs
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-300 tabular-nums">
                    {activeOver.wickets} wkt{activeOver.wickets === 1 ? '' : 's'}
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-300 tabular-nums">
                    {activeOver.boundaries} bndr{activeOver.boundaries === 1 ? '' : 's'}
                  </span>
                </div>
              ) : null}
              <span className="text-slate-400 tabular-nums">
                Avg: <strong className="text-white">{avg.toFixed(1)}</strong> runs/ov
              </span>
            </div>

            {/* Runs per over bar chart */}
            <div className="relative pt-4 pb-1" role="img" aria-label={`Bar chart showing runs scored in last ${overs.length} overs, averaging ${avg.toFixed(1)} runs per over.`}>
              <div className="relative h-40 flex items-end justify-between gap-2 px-1">
                {/* Average reference line */}
                {avg > 0 && (
                  <div
                    className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-pitch-400/50 z-10 flex justify-end"
                    style={{ bottom: `${avgLinePct}%` }}
                  >
                    <span className="-mt-4 rounded bg-navy-950/90 px-1.5 py-0.5 text-[9px] font-bold text-pitch-400 tabular-nums">
                      AVG {avg.toFixed(1)}
                    </span>
                  </div>
                )}

                {overs.map((over) => {
                  const heightPct = Math.max(8, (over.runs / maxRuns) * 100);
                  const isSelected = activeOver?.over === over.over;
                  const meta = BUCKET_COLORS[over.bucket];
                  return (
                    <button
                      key={`${over.innings}-${over.over}`}
                      type="button"
                      onMouseEnter={() => setHoveredOver(over)}
                      onFocus={() => setHoveredOver(over)}
                      className="group relative flex-1 h-full flex flex-col items-center justify-end gap-1 focus-visible:outline-none"
                      aria-label={`${over.label}: ${over.runs} runs, ${over.wickets} wickets, bucket ${over.bucket}`}
                    >
                      <span
                        className={cn(
                          'text-[10px] font-bold tabular-nums transition-colors',
                          isSelected ? 'text-white' : 'text-slate-400'
                        )}
                      >
                        {over.runs}
                      </span>
                      <div className="relative w-full max-w-[44px] flex-1 flex items-end">
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={cn(
                            'w-full rounded-t-lg transition-all duration-300 relative',
                            meta.bar,
                            isSelected
                              ? 'opacity-100 ring-2 ring-white/40 shadow-lg'
                              : 'opacity-75 group-hover:opacity-100'
                          )}
                        >
                          {over.wickets > 0 && (
                            <span
                              title={`${over.wickets} wicket(s)`}
                              className="absolute -top-2 left-1/2 -translate-x-1/2 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-extrabold text-white shadow ring-2 ring-navy-950"
                            >
                              W
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={cn(
                          'text-[10px] font-semibold tabular-nums mt-0.5',
                          isSelected ? 'text-white' : 'text-slate-500'
                        )}
                      >
                        {over.label.replace('Ov ', '')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Historical bucket frequency */}
            <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <span>Match Bucket Hit Rate</span>
                <span className="text-slate-500 tabular-nums">
                  {overs.length} recent overs
                </span>
              </div>
              <div className="grid sm:grid-cols-3 gap-2.5">
                {(insights?.historicalDistribution ?? []).map((item) => {
                  const meta = BUCKET_COLORS[item.bucket];
                  return (
                    <div
                      key={item.bucket}
                      className="rounded-xl border border-white/[0.06] bg-navy-900/60 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className={cn('font-bold', meta.text)}>
                          {meta.label}
                        </span>
                        <span className="font-extrabold text-white tabular-nums">
                          {item.percentage}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-navy-800">
                        <div
                          className={cn('h-full rounded-full transition-all duration-500', meta.bar)}
                          style={{ width: `${item.percentage}%` }}
                        />
                      </div>
                      <p className="text-[10px] text-slate-500 tabular-nums">
                        {item.count} completed over{item.count === 1 ? '' : 's'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

