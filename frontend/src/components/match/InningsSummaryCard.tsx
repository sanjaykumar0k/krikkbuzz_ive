import { Sparkles, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { InningsSummaryData } from '@/lib/types';

export function InningsSummaryCard({
  summaries,
}: {
  summaries: InningsSummaryData[];
}) {
  if (!summaries.length) return null;

  return (
    <section
      aria-label="AI Innings Summaries"
      className={
        summaries.length === 1
          ? 'grid gap-4 grid-cols-1'
          : 'grid gap-4 md:grid-cols-2'
      }
    >
      {summaries.map((item) => (
        <Card
          key={`${item.matchId}-inn-${item.innings}`}
          className="border-pitch-500/30 bg-gradient-to-br from-navy-800/90 to-navy-900/95"
        >
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-pitch-400" aria-hidden="true" />
              <CardTitle>
                Innings {item.innings} Summary · {item.team}
              </CardTitle>
            </div>
            <Badge variant={item.source === 'gemini' ? 'success' : 'info'}>
              {item.source === 'gemini' ? 'Gemini AI' : 'Verified Summary'}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-display text-2xl font-extrabold text-white tabular-nums">
                {item.score}/{item.wickets}{' '}
                <span className="text-sm font-semibold text-slate-400">
                  ({item.overs} ov)
                </span>
              </p>
              <span className="text-xs font-semibold text-pitch-400 tabular-nums">
                RR {item.runRate.toFixed(2)}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {item.summary}
            </p>
            <ul className="space-y-2 pt-1" aria-label="Innings highlights">
              {item.highlights.map((highlight, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-xl border border-white/[0.06] bg-navy-950/60 px-3 py-2 text-xs text-slate-200"
                >
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-pitch-400 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{highlight}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}

