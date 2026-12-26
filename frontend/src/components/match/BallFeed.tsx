import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Radio } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import type { Ball } from '@/lib/types';
import {
  cn,
  getBallBadgeClass,
  getBallLabel,
  getBallResultTitle,
} from '@/lib/utils';

type FeedFilter = 'all' | 'boundaries' | 'wickets' | 'extras';

interface BallFeedProps {
  balls: Ball[];
  isLoading: boolean;
  fillHeight?: boolean;
}

export function BallFeed({ balls, isLoading, fillHeight = false }: BallFeedProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [autoFollow, setAutoFollow] = useState(true);
  const [newBallCount, setNewBallCount] = useState(0);
  const [filter, setFilter] = useState<FeedFilter>('all');
  const prevLengthRef = useRef(balls.length);

  // Pre-compute over totals for clean "END OF OVER" broadcast banners.
  const overSummaries = new Map<string, { runs: number; wickets: number; legalBalls: number }>();
  for (const b of balls) {
    const key = `${b.innings}-${b.over}`;
    const entry = overSummaries.get(key) ?? { runs: 0, wickets: 0, legalBalls: 0 };
    entry.runs += b.runs + b.extras;
    if (b.isWicket) entry.wickets += 1;
    if (b.isLegal) entry.legalBalls += 1;
    overSummaries.set(key, entry);
  }

  const orderedAll = [...balls].sort((a, b) => b.seq - a.seq);
  const ordered = orderedAll.filter((b) => {
    if (filter === 'boundaries') return (b.runs === 4 || b.runs === 6) && b.extraType === 'NONE';
    if (filter === 'wickets') return b.isWicket;
    if (filter === 'extras') return b.extraType !== 'NONE';
    return true;
  });

  useEffect(() => {
    const added = balls.length - prevLengthRef.current;
    prevLengthRef.current = balls.length;

    if (added > 0) {
      if (autoFollow && scrollRef.current) {
        scrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        setNewBallCount((prev) => prev + added);
      }
    }
  }, [balls.length, autoFollow]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const atTop = scrollRef.current.scrollTop < 48;
    setAutoFollow(atTop);
    if (atTop) setNewBallCount(0);
  };

  const jumpToLatest = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
    setAutoFollow(true);
    setNewBallCount(0);
  };

  return (
    <Card
      className={cn(
        'flex flex-col border-slate-400/20 overflow-hidden',
        fillHeight && 'h-full'
      )}
    >
      <CardHeader className="flex-wrap gap-2 py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-pitch-500/15 text-pitch-400">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <CardTitle>Ball-by-Ball Commentary</CardTitle>
          <Badge variant="success" className="tabular-nums">
            {balls.length}
          </Badge>
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Filter deliveries">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'boundaries', label: '4s & 6s' },
              { id: 'wickets', label: 'Wickets' },
              { id: 'extras', label: 'Extras' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              aria-pressed={filter === chip.id}
              onClick={() => setFilter(chip.id)}
              className={cn(
                'rounded-lg px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide transition-colors',
                filter === chip.id
                  ? 'bg-pitch-500/20 text-pitch-400'
                  : 'text-slate-400 hover:bg-navy-800 hover:text-white'
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className={cn('relative p-0', fillHeight && 'flex-1 min-h-0 flex flex-col')}>
        {newBallCount > 0 && !autoFollow && (
          <button
            type="button"
            onClick={jumpToLatest}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-10 inline-flex items-center gap-1.5 rounded-full bg-pitch-500 px-3.5 py-1.5 text-xs font-bold text-navy-950 shadow-lg shadow-pitch-500/30 hover:bg-pitch-400 transition-all"
          >
            <ArrowUp className="h-3.5 w-3.5" />
            {newBallCount} new {newBallCount === 1 ? 'ball' : 'balls'}
          </button>
        )}

        <div
          ref={scrollRef}
          onScroll={handleScroll}
          role="log"
          aria-live="polite"
          aria-label="Ball by ball commentary feed"
          className={cn(
            'overflow-y-auto divide-y divide-white/[0.06]',
            fillHeight ? 'flex-1 min-h-0' : 'max-h-[680px]'
          )}
        >
          {isLoading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : ordered.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<Radio className="h-5 w-5" />}
                title={filter === 'all' ? 'No deliveries yet' : `No ${filter} yet`}
                description={
                  filter === 'all'
                    ? 'Live ball-by-ball commentary will appear here automatically as soon as the first delivery is bowled.'
                    : 'Switch back to All to view the complete live delivery feed.'
                }
              />
            </div>
          ) : (
            ordered.map((ball, idx) => {
              const isFour = ball.runs === 4 && ball.extraType === 'NONE';
              const isSix = ball.runs === 6 && ball.extraType === 'NONE';
              const overKey = `${ball.innings}-${ball.over}`;
              const overSum = overSummaries.get(overKey);
              const showOverEndBanner =
                filter === 'all' &&
                ball.isLegal &&
                ball.ball === 6 &&
                overSum &&
                overSum.legalBalls >= 6;

              return (
                <div key={`${ball.matchId}-${ball.seq}`}>
                  {showOverEndBanner && (
                    <div className="flex items-center justify-between gap-3 bg-navy-900/95 border-y border-white/[0.06] px-5 py-2 text-[11px] font-bold">
                      <span className="uppercase tracking-widest text-pitch-400">
                        End of Over {ball.over + 1} · Inn {ball.innings}
                      </span>
                      <span className="text-slate-200 tabular-nums">
                        {overSum.runs} runs · {overSum.wickets} wkt
                        {overSum.wickets === 1 ? '' : 's'}
                      </span>
                    </div>
                  )}

                  <article
                    className={cn(
                      'relative flex gap-3 px-4 sm:px-5 py-3 transition-colors hover:bg-white/[0.03]',
                      idx === 0 && 'animate-slide-in bg-pitch-500/[0.03]',
                      ball.isWicket && 'border-l-2 border-l-rose-500 bg-rose-500/[0.03]',
                      isSix && 'border-l-2 border-l-amber-400 bg-amber-400/[0.03]',
                      isFour && 'border-l-2 border-l-pitch-500 bg-pitch-500/[0.03]'
                    )}
                  >
                    <div className="flex flex-col items-center gap-1.5 shrink-0 w-12">
                      <span className="text-xs font-bold text-slate-300 tabular-nums">
                        {ball.over}.{ball.ball}
                      </span>
                      <span
                        className={cn(
                          'inline-flex h-8 min-w-[2rem] items-center justify-center rounded-full border px-2 text-xs font-extrabold tabular-nums',
                          getBallBadgeClass(ball)
                        )}
                      >
                        {getBallLabel(ball)}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={cn(
                              'text-sm font-bold',
                              ball.isWicket
                                ? 'text-rose-300'
                                : isSix
                                  ? 'text-amber-300'
                                  : isFour
                                    ? 'text-pitch-400'
                                    : 'text-white'
                            )}
                          >
                            {getBallResultTitle(ball)}
                          </span>
                          <span className="text-xs text-slate-500">
                            {ball.bowler} to {ball.batsman}
                          </span>
                        </div>
                        <span className="text-[10px] font-medium text-slate-500 tabular-nums">
                          #{ball.seq}
                        </span>
                      </div>
                      <p className="mt-1 text-sm leading-relaxed text-slate-300">
                        {ball.commentary}
                      </p>
                    </div>
                  </article>
                </div>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
}
