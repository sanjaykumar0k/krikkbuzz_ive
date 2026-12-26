import { useQuery } from '@tanstack/react-query';
import { Flame, Sparkles, Zap } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { api } from '@/lib/api';

export function MatchHighlightsPanel({
  matchId,
  fillHeight = false,
}: {
  matchId: string;
  fillHeight?: boolean;
}) {
  const query = useQuery({
    queryKey: ['match-highlights', matchId],
    queryFn: () => api.getHighlights(matchId),
    refetchInterval: 6_000,
  });

  if (query.isLoading) {
    return <Skeleton className="h-80 w-full rounded-2xl" />;
  }

  const data = query.data;
  if (!data || (data.turningPoints.length === 0 && !data.latestOverRecap)) {
    return (
      <Card className={fillHeight ? 'h-full' : ''}>
        <CardContent className="p-6">
          <EmptyState
            icon={<Flame className="h-5 w-5" />}
            title="No highlights yet"
            description="Sixes, wickets, big overs, and grounded post-over recaps appear automatically as the match progresses."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={fillHeight ? 'h-full flex flex-col overflow-hidden' : 'overflow-hidden'}>
      <CardHeader className="py-3.5 shrink-0">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-pitch-400" />
          <CardTitle>Match Highlights &amp; Turning Points</CardTitle>
        </div>
        <div className="flex gap-1.5 text-[10px]">
          <Badge variant="info" className="tabular-nums">{data.stats.totalFours}×4</Badge>
          <Badge variant="warning" className="tabular-nums">{data.stats.totalSixes}×6</Badge>
          <Badge variant="danger" className="tabular-nums">{data.stats.totalWickets} W</Badge>
        </div>
      </CardHeader>
      <CardContent className={`space-y-3 p-4 overflow-y-auto ${fillHeight ? 'flex-1 min-h-0' : 'max-h-[580px]'}`}>
        {data.latestOverRecap && (
          <div className="rounded-2xl border border-pitch-400/35 bg-gradient-to-r from-[#FFAA00]/15 to-transparent p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-pitch-300">
                <Sparkles className="h-3.5 w-3.5" />
                Latest Over Recap · Inn {data.latestOverRecap.innings} Over {data.latestOverRecap.over}
              </span>
              <span className="text-xs font-black text-white tabular-nums">
                {data.latestOverRecap.runs} runs · {data.latestOverRecap.wickets}w
              </span>
            </div>
            <p className="text-xs text-slate-200">{data.latestOverRecap.headline}</p>
          </div>
        )}

        <div className="space-y-2">
          {data.turningPoints.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-white/[0.08] bg-navy-900/80 px-3.5 py-2.5 flex items-start justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge
                    variant={
                      item.type === 'wicket'
                        ? 'danger'
                        : item.type === 'six'
                          ? 'warning'
                          : 'info'
                    }
                    className="py-0 px-1.5 text-[9px]"
                  >
                    <Zap className="h-2.5 w-2.5" />
                    {item.badge}
                  </Badge>
                  <p className="text-xs font-bold text-white">{item.title}</p>
                </div>
                <p className="text-[11px] text-slate-300 leading-snug">{item.detail}</p>
              </div>
              <span className="text-[10px] font-semibold text-slate-400 tabular-nums shrink-0">
                {item.overLabel}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

